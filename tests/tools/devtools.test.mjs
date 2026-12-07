import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fixtures } from '../helpers.mjs';
import { importDevTools } from '../../flutter-what-if/scripts/import-devtools.mjs';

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
