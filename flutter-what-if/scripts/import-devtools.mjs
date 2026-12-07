#!/usr/bin/env node
// Convert a Flutter DevTools Performance snapshot into a labelled artefact.
// Never invents timings: every number comes from the snapshot. Frame times
// are Benchmark measured only when the snapshot says it was a profile build.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const usage = `Usage: node scripts/import-devtools.mjs --in FILE [--out FILE]

Reads a DevTools Performance JSON export and writes a what-if/devtools@1
artefact. Attach it to an evidence record as artifacts.devtools.`;

function integer(value, label) {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(`${label} must be a nonnegative integer.`);
  return value;
}

export function importDevTools(snapshot) {
  if (snapshot?.devToolsSnapshot !== true || !snapshot.performance || typeof snapshot.performance !== 'object') {
    throw new Error('Expected a DevTools Performance snapshot JSON export.');
  }
  const { flutterFrames, displayRefreshRate } = snapshot.performance;
  if (!Array.isArray(flutterFrames) || !flutterFrames.length) {
    throw new Error('The snapshot contains no recorded frames.');
  }
  const fields = ['number', 'startTime', 'build', 'raster', 'elapsed', 'vsyncOverhead'];
  const frames = flutterFrames.map((frame, index) => {
    for (const field of fields) integer(frame?.[field], `Frame ${index + 1} ${field}`);
    return {
      number: frame.number,
      startTimeUs: frame.startTime,
      uiUs: frame.build,
      rasterUs: frame.raster,
      elapsedUs: frame.elapsed,
      vsyncOverheadUs: frame.vsyncOverhead,
    };
  }).sort((a, b) => a.startTimeUs - b.startTimeUs);
  const hz = typeof displayRefreshRate === 'number' && displayRefreshRate > 0 ? displayRefreshRate : null;
  const app = snapshot.connectedApp ?? {};
  const profile = app.isProfileBuild === true;
  return {
    schema: 'what-if/devtools@1',
    evidence: profile ? 'benchmark-measured' : 'experimentally-observed',
    capture: {
      tool: 'Flutter DevTools Performance snapshot',
      devToolsVersion: snapshot.devToolsVersion ?? null,
      flutterVersion: app.flutterVersion ?? null,
      operatingSystem: app.operatingSystem ?? null,
      mode: profile ? 'profile' : app.isProfileBuild === false ? 'debug or release (not profile)' : 'unspecified',
      displayRefreshRate: hz,
      frames: frames.length,
    },
    frames,
    notes: [
      'UI and raster durations are the snapshot’s own frame summaries. They do not identify which widgets rebuilt.',
      profile
        ? 'The snapshot is from a profile build, so the durations are labelled Benchmark measured.'
        : 'The snapshot is not marked as a profile build, so the durations are not labelled Benchmark measured.',
      'This import never estimates missing frames or extrapolates beyond the recorded range.',
    ],
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { in: { type: 'string' }, out: { type: 'string' }, help: { type: 'boolean', short: 'h' } } });
  if (values.help || !values.in) { console.log(usage); process.exit(values.help ? 0 : 2); }
  const artefact = importDevTools(JSON.parse(readFileSync(values.in, 'utf8')));
  const out = values.out ?? 'devtools.json';
  writeFileSync(out, JSON.stringify(artefact, null, 1));
  console.log(`${out}: ${artefact.frames.length} frames, ${artefact.evidence}, ${artefact.capture.mode}`);
}
