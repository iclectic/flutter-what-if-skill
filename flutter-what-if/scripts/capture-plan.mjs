#!/usr/bin/env node
// Write a runtime capture plan from this machine's capabilities. It never
// runs the app, starts a device, or invents frame times.
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { detectCapabilities } from '../experiment-engine/node/environment.mjs';
import { describeProject } from './detect.mjs';

const usage = `Usage: node scripts/capture-plan.mjs [--project DIR] [--devices] [--out FILE]

Prints (or writes) a capture plan for runtime-investigation mode. Profile-mode
frame times are only collected if the user later supplies a DevTools snapshot.`;

export function capturePlan({ capabilities, project = null } = {}) {
  const flutter = capabilities.flutter;
  const devices = capabilities.devices;
  const profile = capabilities.modes?.['profile-mode-frames'];
  const steps = [];
  if (flutter) {
    steps.push({
      id: 'widget-tests',
      evidence: 'experimentally-observed',
      title: 'Instrumented widget tests',
      why: 'Debug-mode build counts, lifecycle events and visible output. Not frame times.',
      command: 'node scripts/run.mjs --experiment <experiment.json> --package <workspace> --out evidence.json',
    });
    steps.push({
      id: 'aot-benchmark',
      evidence: 'benchmark-measured',
      title: 'AOT-compiled micro-benchmark',
      why: 'Host timings for pure Dart work with interleaved samples. Not UI frames.',
      command: 'Declare a benchmark block in the experiment, then re-run scripts/run.mjs.',
    });
  } else {
    steps.push({
      id: 'no-flutter',
      evidence: 'not-established',
      title: 'Flutter is not available on this machine',
      why: 'Do not invent rebuild counts or timings. Use source-analysis mode and recorded labs as reference.',
      command: 'node scripts/inspect-project.mjs <app> --summary',
    });
  }
  const deviceList = Array.isArray(devices) ? devices : [];
  const profileReady = profile === true || deviceList.some(device => !device.emulator && device.platform !== 'web-javascript');
  steps.push({
    id: 'devtools-profile',
    evidence: profileReady ? 'available' : (devices === null ? 'unknown' : 'unavailable'),
    title: 'DevTools Performance snapshot in profile mode',
    why: profileReady
      ? 'A physical or desktop profile target is listed. Frame times from that capture can be labelled Benchmark measured.'
      : devices === null
        ? 'Devices were not queried. Re-run with --devices before claiming a profile target exists.'
        : 'No non-web, non-emulator device was listed. Do not label frame times as Benchmark measured without a profile-build snapshot.',
    command: [
      'node scripts/profile-run.mjs --out timeline.json',
      flutter ? 'flutter run --profile -d <device>' : 'Install Flutter, then flutter run --profile -d <device>',
      'In DevTools Performance, record a timeline and export the snapshot JSON',
      'node scripts/import-devtools.mjs --in snapshot.json --out devtools.json',
      'node scripts/import-timeline.mjs --in start_up_info.json --profile --out timeline.json',
      'node scripts/attach-devtools.mjs --evidence evidence.json --in snapshot.json --write',
    ].join('\n'),
  });
  return {
    schema: 'what-if/capture-plan@1',
    generatedAt: new Date().toISOString(),
    project: project ? { path: project.path, name: project.name ?? null, flutter: project.flutter, statePackages: project.statePackages } : null,
    capabilities: {
      flutter: flutter ? `${flutter.version} (${flutter.channel})` : null,
      dart: capabilities.dart ?? null,
      devices: devices === null ? 'not-queried' : deviceList,
      profileModeFrames: profile ?? null,
    },
    steps,
    notes: [
      'This plan does not collect observations. Following it produces evidence only when the named commands are actually run.',
      'Debug-mode tests are not profile-mode frame times. Never copy widget-test durations into a benchmark claim.',
      'Importing a snapshot that is not a profile build keeps the timings but does not label them Benchmark measured.',
    ],
  };
}

export function capturePlanMarkdown(plan) {
  const devices = plan.capabilities.devices;
  const deviceLines = devices === 'not-queried'
    ? '- Devices were not queried (`--devices` was not passed).'
    : Array.isArray(devices) && devices.length
      ? devices.map(device => `- ${device.name} (\`${device.id}\`, ${device.platform}${device.emulator ? ', emulator' : ''})`).join('\n')
      : '- None listed.';
  return `# Runtime capture plan

- **Generated:** ${plan.generatedAt}
- **Flutter:** ${plan.capabilities.flutter ?? 'not available'}
- **Dart:** ${plan.capabilities.dart ?? 'not available'}
${plan.project ? `- **Project:** ${plan.project.name ?? plan.project.path} (read-only)` : '- **Project:** none'}

## Devices

${deviceLines}

## Steps

${plan.steps.map(step => `### ${step.title}

Evidence class if completed: **${step.evidence}**.

${step.why}

\`\`\`
${step.command}
\`\`\`
`).join('\n')}
## Notes

${plan.notes.map(note => `- ${note}`).join('\n')}
`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: {
    project: { type: 'string' }, devices: { type: 'boolean' }, out: { type: 'string' }, help: { type: 'boolean', short: 'h' },
  } });
  if (values.help) { console.log(usage); process.exit(0); }
  try {
    const capabilities = detectCapabilities({ includeDevices: values.devices });
    const project = values.project ? describeProject(values.project) : null;
    const plan = capturePlan({ capabilities, project });
    const markdown = capturePlanMarkdown(plan);
    if (values.out) {
      const target = resolve(values.out);
      writeFileSync(target, target.endsWith('.json') ? JSON.stringify(plan, null, 1) : markdown);
      console.log(target);
    } else process.stdout.write(markdown);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
