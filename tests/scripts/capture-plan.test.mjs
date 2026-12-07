import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fixtures, recorded, skillRoot } from '../helpers.mjs';
import { capturePlan, capturePlanMarkdown } from '../../flutter-what-if/scripts/capture-plan.mjs';
import { attachDevTools } from '../../flutter-what-if/scripts/attach-devtools.mjs';
import { writeDecisionReport } from '../../flutter-what-if/scripts/decision-report.mjs';

const node = (script, args) => spawnSync(process.execPath, [join(skillRoot, 'scripts', script), ...args], { encoding: 'utf8' });

test('a capture plan without devices does not claim a profile target', () => {
  const plan = capturePlan({
    capabilities: {
      flutter: { version: '3.50.2', channel: 'stable' },
      dart: '3.14.2',
      devices: null,
      modes: { 'profile-mode-frames': 'unknown (run with --devices)' },
    },
  });
  const markdown = capturePlanMarkdown(plan);
  assert.equal(plan.steps.find(step => step.id === 'devtools-profile').evidence, 'unknown');
  assert.match(markdown, /Devices were not queried/);
  assert.doesNotMatch(markdown, /frames were measured/);
});

test('a capture plan with no Flutter stays in source-analysis', () => {
  const plan = capturePlan({ capabilities: { flutter: null, dart: null, devices: [], modes: { 'profile-mode-frames': false } } });
  assert.equal(plan.steps[0].id, 'no-flutter');
  assert.match(capturePlanMarkdown(plan), /Do not invent rebuild counts/);
});

test('decision-report CLI writes the break-even conclusion', async () => {
  const dir = mkdtempSync(join(os.tmpdir(), 'what-if-adr-'));
  try {
    const out = join(dir, 'decision.md');
    const result = await writeDecisionReport({ lab: 'break-even', out });
    assert.equal(result.status, 'Rejected');
    assert.match(readFileSync(out, 'utf8'), /original implementation remains preferable/i);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('attach-devtools CLI refuses to invent an evidence record', () => {
  const result = node('attach-devtools.mjs', ['--in', join(fixtures, 'devtools', 'performance-snapshot.json')]);
  assert.equal(result.status, 2);
});

test('attach-devtools CLI writes artifacts.devtools and leaves analysis alone', () => {
  const dir = mkdtempSync(join(os.tmpdir(), 'what-if-attach-'));
  try {
    const evidence = join(dir, 'evidence.json');
    const original = recorded('keys-identity');
    writeFileSync(evidence, JSON.stringify(original));
    const result = node('attach-devtools.mjs', [
      '--evidence', evidence,
      '--in', join(fixtures, 'devtools', 'performance-snapshot.json'),
      '--write',
    ]);
    assert.equal(result.status, 0, result.stderr);
    const attached = JSON.parse(readFileSync(evidence, 'utf8'));
    assert.equal(attached.artifacts.devtools.schema, 'what-if/devtools@1');
    assert.equal(attached.analysis.conclusion.class, original.analysis.conclusion.class);
    assert.deepEqual(attachDevTools(original, JSON.parse(readFileSync(join(fixtures, 'devtools', 'performance-snapshot.json'), 'utf8'))).traces, original.traces);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
