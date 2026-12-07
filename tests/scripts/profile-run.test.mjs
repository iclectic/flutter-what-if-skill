import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fixtures, skillRoot } from '../helpers.mjs';
import { importTimeline, importStartupInfo } from '../../flutter-what-if/scripts/import-timeline.mjs';
import { profileRun } from '../../flutter-what-if/scripts/profile-run.mjs';

test('import-timeline copies Frame durations and does not invent missing splits', () => {
  const snapshot = JSON.parse(readFileSync(join(fixtures, 'devtools', 'startup-timeline.json'), 'utf8'));
  const profile = importTimeline(snapshot, { profile: true });
  assert.equal(profile.schema, 'what-if/devtools@1');
  assert.equal(profile.evidence, 'benchmark-measured');
  assert.equal(profile.frames.length, 2);
  assert.equal(profile.frames[0].elapsedUs, 8000);
  assert.equal(profile.frames[0].uiUs, 4000);
  assert.equal(profile.frames[0].rasterUs, 2500);
  const debug = importTimeline(snapshot, { profile: false });
  assert.equal(debug.evidence, 'experimentally-observed');
});

test('import-timeline refuses an empty trace instead of fabricating frames', () => {
  assert.throws(() => importTimeline({ traceEvents: [{ name: 'SomethingElse', ph: 'X', ts: 1, dur: 2 }] }), /no Frame events/i);
});

test('import-startup-info copies Flutter summary fields and omits missing ones', () => {
  const startup = importStartupInfo({ timeToFirstFrameMicros: 27030, timeToFirstFrameRasterizedMicros: 139817 });
  assert.equal(startup.timeToFirstFrameMicros, 27030);
  assert.equal(startup.timeToFirstFrameRasterizedMicros, 139817);
  assert.equal(Object.hasOwn(startup, 'engineEnterTimestampMicros'), false);
});

test('the recorded Linux desktop profile capture keeps UI and raster unfilled', () => {
  const capture = JSON.parse(readFileSync(join(fixtures, 'devtools', 'linux-desktop-profile-startup.json'), 'utf8'));
  assert.equal(capture.schema, 'what-if/devtools@1');
  assert.equal(capture.evidence, 'benchmark-measured');
  assert.equal(capture.capture.device.platform, 'linux-x64');
  assert.ok(capture.frames.length >= 1);
  assert.ok(capture.frames.every(frame => frame.uiUs == null && frame.rasterUs == null));
  assert.ok(Number.isInteger(capture.startup?.timeToFirstFrameMicros));
});

test('profile-run without a usable device does not invent timings', async () => {
  const original = process.env.PATH;
  process.env.PATH = '/bin';
  try {
    const result = await profileRun({ timeoutMs: 5_000 });
    assert.equal(result.status, 'not-executed');
    assert.equal(result.artefact, null);
    assert.match(result.reason, /Flutter SDK not found|No non-web/i);
  } finally {
    process.env.PATH = original;
  }
});
