import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fixtures } from '../helpers.mjs';
import { importDevTools } from '../../flutter-what-if/scripts/import-devtools.mjs';
import { attachDevTools } from '../../flutter-what-if/scripts/attach-devtools.mjs';
import { recorded } from '../helpers.mjs';

const snapshot = JSON.parse(readFileSync(join(fixtures, 'devtools', 'performance-snapshot.json'), 'utf8'));

test('a profile snapshot is labelled Benchmark measured and keeps the original timings', () => {
  const artefact = importDevTools(snapshot);
  assert.equal(artefact.schema, 'what-if/devtools@1');
  assert.equal(artefact.evidence, 'benchmark-measured');
  assert.equal(artefact.capture.mode, 'profile');
  assert.deepEqual(artefact.frames.map(frame => frame.uiUs), [2100, 8000, 1900]);
});

test('a snapshot that is not a profile build is not labelled as measured', () => {
  const copy = structuredClone(snapshot);
  copy.connectedApp.isProfileBuild = false;
  const artefact = importDevTools(copy);
  assert.equal(artefact.evidence, 'experimentally-observed');
  assert.match(artefact.capture.mode, /not profile/);
});

test('invalid snapshots are rejected without producing numbers', () => {
  assert.throws(() => importDevTools({}), /Expected a DevTools/);
  assert.throws(() => importDevTools({ ...snapshot, performance: { flutterFrames: [] } }), /no recorded frames/);
});

test('attaching a Chrome-format timeline does not change traces or outcomes', async () => {
  const { attachTimeline } = await import('../../flutter-what-if/scripts/attach-timeline.mjs');
  const timeline = JSON.parse(readFileSync(join(fixtures, 'devtools', 'startup-timeline.json'), 'utf8'));
  const original = recorded('rebuild-rendering');
  const attached = attachTimeline(original, timeline, { profile: true });
  assert.equal(attached.analysis.conclusion.class, original.analysis.conclusion.class);
  assert.deepEqual(attached.traces, original.traces);
  assert.equal(attached.artifacts.devtools.evidence, 'benchmark-measured');
  assert.equal(attached.artifacts.devtools.frames[0].uiUs, 4000);
  assert.throws(() => attachTimeline(attached, timeline, { profile: true }), /already has artifacts.devtools/);
});

test('attaching a snapshot does not change traces or outcomes', () => {
  const original = recorded('rebuild-rendering');
  const attached = attachDevTools(original, snapshot);
  assert.equal(attached.analysis.conclusion.class, original.analysis.conclusion.class);
  assert.deepEqual(attached.traces, original.traces);
  assert.equal(attached.artifacts.devtools.evidence, 'benchmark-measured');
  assert.throws(() => attachDevTools(attached, snapshot), /already has artifacts.devtools/);
  const replaced = attachDevTools(attached, { ...snapshot, connectedApp: { ...snapshot.connectedApp, isProfileBuild: false } }, { replace: true });
  assert.equal(replaced.artifacts.devtools.evidence, 'experimentally-observed');
});
