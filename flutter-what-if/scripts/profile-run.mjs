#!/usr/bin/env node
// Attempt a profile-mode Flutter run on a listed desktop or device and import
// the Chrome-format startup timeline. Never invents frame times: if the
// toolchain, device or trace is missing, it writes a not-executed record.
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { spawnSync } from 'node:child_process';
import { detectCapabilities } from '../experiment-engine/node/environment.mjs';
import { importTimeline, importStartupInfo } from './import-timeline.mjs';
import { capturePlan } from './capture-plan.mjs';

const usage = `Usage: node scripts/profile-run.mjs [--device ID] [--out FILE] [--keep]

Runs a tiny Flutter app with \`flutter run --profile --trace-startup\` on a
non-web target. Writes a what-if/devtools@1 artefact when the trace contains
Frame events. Exits 2 without fabricating timings when no profile target or
toolchain is available.`;

const probe = (command, args, options = {}) =>
  spawnSync(command, args, { encoding: 'utf8', timeout: options.timeoutMs ?? 120_000, cwd: options.cwd, env: { ...process.env, ...options.env } });

function profileTarget(devices, requested) {
  const list = Array.isArray(devices) ? devices : [];
  const usable = list.filter(device => device.platform !== 'web-javascript');
  if (requested) return usable.find(device => device.id === requested || device.id.startsWith(requested)) ?? null;
  return usable.find(device => !device.emulator) ?? usable[0] ?? null;
}

function findTimeline(root) {
  const names = ['start_up_info.json', 'flutter_devtools_timeline.json', 'start_up_timeline.json'];
  const found = [];
  const walk = dir => {
    let entries = [];
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      const path = join(dir, entry.name);
      if (entry.isDirectory() && entry.name !== '.dart_tool' && entry.name !== 'ephemeral') walk(path);
      else if (names.includes(entry.name) || /timeline.*\.json$/i.test(entry.name)) {
        found.push(path);
      }
    }
  };
  walk(root);
  return found;
}

export function linuxToolchainReady() {
  const doctor = probe('flutter', ['doctor', '--verbose']);
  const text = `${doctor.stdout ?? ''}\n${doctor.stderr ?? ''}`;
  if (!/\[✓\] Linux toolchain/.test(text)) return false;
  const scratch = mkdtempSync(join(tmpdir(), 'what-if-cxx-'));
  const source = join(scratch, 'probe.cc');
  writeFileSync(source, 'int main(){return 0;}\n');
  const link = probe('clang++', [source, '-o', join(scratch, 'probe')], { timeoutMs: 15_000 });
  rmSync(scratch, { recursive: true, force: true });
  return link.status === 0;
}

function excerpt(text, limit = 1800) {
  const markers = ['CMake Error', 'Error: ', 'cannot find -l', 'FAILED:'];
  for (const marker of markers) {
    const index = text.indexOf(marker);
    if (index >= 0) return text.slice(index, index + limit);
  }
  return text.slice(-limit);
}

function writeHarness(dir) {
  const created = probe('flutter', ['create', '--project-name', 'what_if_profile_harness', '--platforms', 'linux', '--offline', dir], { timeoutMs: 180_000 });
  if (created.status !== 0) {
    probe('flutter', ['create', '--project-name', 'what_if_profile_harness', '--platforms', 'linux', dir], { timeoutMs: 180_000 });
  }
  writeFileSync(join(dir, 'lib/main.dart'), `import 'package:flutter/material.dart';

void main() => runApp(const MaterialApp(home: Scaffold(body: _List())));

class _List extends StatelessWidget {
  const _List();
  @override
  Widget build(BuildContext context) => ListView(
        children: [for (var i = 0; i < 32; i++) ListTile(title: Text('Item \$i'))],
      );
}
`);
}

export async function profileRun({ device = null, keep = false, timeoutMs = 600_000 } = {}) {
  const capabilities = detectCapabilities({ includeDevices: true });
  const plan = capturePlan({ capabilities });
  const target = profileTarget(capabilities.devices, device);
  if (!capabilities.flutter) {
    return { status: 'not-executed', reason: 'Flutter SDK not found on PATH.', plan, artefact: null };
  }
  if (!target) {
    return { status: 'not-executed', reason: 'No non-web Flutter device is listed. Re-run with a desktop or hardware target.', plan, artefact: null };
  }
  if (target.platform === 'linux-x64' && !linuxToolchainReady()) {
    return { status: 'not-executed', reason: 'The Linux desktop toolchain is incomplete (ninja, GTK 3, clang, or libstdc++).', plan, artefact: null, device: target };
  }
  const root = mkdtempSync(join(tmpdir(), 'what-if-profile-'));
  const outputs = join(root, 'timeline-out');
  writeHarness(root);
  const commands = [];
  const pub = probe('flutter', ['pub', 'get'], { cwd: root, timeoutMs: 180_000 });
  commands.push({ command: 'flutter pub get', code: pub.status, stderrTail: (pub.stderr ?? '').slice(-500) });
  if (pub.status !== 0) {
    if (!keep) rmSync(root, { recursive: true, force: true });
    return { status: 'failed', reason: 'flutter pub get failed in the profile harness.', plan, artefact: null, device: target, commands, workspace: keep ? root : null };
  }
  mkdirSync(outputs, { recursive: true });
  const run = probe('flutter', ['run', '--profile', '--trace-startup', '--await-first-frame-when-tracing', '-d', target.id], {
    cwd: root,
    timeoutMs,
    env: { FLUTTER_TEST_OUTPUTS_DIR: outputs },
  });
  commands.push({
    command: `flutter run --profile --trace-startup --await-first-frame-when-tracing -d ${target.id}`,
    code: run.status,
    timedOut: run.error?.code === 'ETIMEDOUT',
    stderrTail: excerpt(`${run.stdout ?? ''}\n${run.stderr ?? ''}`),
  });
  const traces = [...findTimeline(outputs), ...findTimeline(root)];
  let artefact = null;
  let reason = null;
  for (const path of traces) {
    if (path.endsWith('start_up_info.json')) continue;
    try {
      artefact = importTimeline(JSON.parse(readFileSync(path, 'utf8')), { profile: true });
      artefact.capture.device = { id: target.id, name: target.name, platform: target.platform };
      artefact.capture.source = path;
      break;
    } catch (error) {
      reason = `${path}: ${error.message}`;
    }
  }
  if (artefact) {
    artefact.notes.push(`Captured on ${target.platform} (${target.name}). This is a 32-item ListView harness, not a built-in laboratory workload and not a physical device.`);
    const infoPath = traces.find(path => path.endsWith('start_up_info.json'));
    if (infoPath) {
      try {
        artefact.startup = importStartupInfo(JSON.parse(readFileSync(infoPath, 'utf8')));
        artefact.notes.push('Flutter start_up_info.json fields were copied as process startup summaries. They are not per-frame UI or raster splits.');
      } catch (error) {
        artefact.notes.push(`start_up_info.json was present but not copied: ${error.message}`);
      }
    }
  }
  if (!artefact) {
    reason ??= traces.length
      ? 'Timeline files were present but contained no Frame events.'
      : 'flutter run --profile --trace-startup wrote no timeline JSON.';
    if (!keep) rmSync(root, { recursive: true, force: true });
    return { status: run.status === 0 ? 'failed' : 'failed', reason, plan, artefact: null, device: target, commands, workspace: keep ? root : null };
  }
  if (!keep) rmSync(root, { recursive: true, force: true });
  return { status: 'executed', plan, artefact, device: target, commands, workspace: keep ? root : null };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { values } = parseArgs({ options: {
    device: { type: 'string' }, out: { type: 'string' }, keep: { type: 'boolean' },
    help: { type: 'boolean', short: 'h' },
  } });
  if (values.help) { console.log(usage); process.exit(0); }
  try {
    const result = await profileRun({ device: values.device, keep: values.keep });
    if (values.out && result.artefact) writeFileSync(resolve(values.out), JSON.stringify(result.artefact, null, 1));
    console.log(JSON.stringify({
      status: result.status,
      reason: result.reason ?? null,
      device: result.device ?? null,
      evidence: result.artefact?.evidence ?? null,
      frames: result.artefact?.frames?.length ?? 0,
      commands: result.commands ?? null,
      workspace: result.workspace ?? null,
      out: values.out && result.artefact ? resolve(values.out) : null,
    }, null, 2));
    if (result.status !== 'executed') process.exitCode = 2;
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
