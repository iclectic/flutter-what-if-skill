import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fixtures, skillRoot } from '../helpers.mjs';

const hasDart = spawnSync('dart', ['--version']).status === 0;
const marker = join(os.tmpdir(), 'what-if-hostile-executed');

test('a hostile project is parsed but nothing in it runs', { skip: !hasDart && 'Dart SDK not on PATH' }, () => {
  rmSync(marker, { force: true });
  const out = mkdtempSync(join(os.tmpdir(), 'what-if-inspect-'));
  try {
    const project = join(fixtures, 'projects', 'hostile_app');
    const result = spawnSync(process.execPath, [join(skillRoot, 'scripts', 'inspect-project.mjs'), project, '--include-tests', '--out', join(out, 'a.json')], { encoding: 'utf8', timeout: 300_000 });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(existsSync(marker), false, 'project code was executed');
    assert.equal(existsSync(join(project, '.dart_tool')), false, 'dependencies were resolved inside the project');
    const report = JSON.parse(readFileSync(join(out, 'a.json'), 'utf8'));
    const kinds = report.findings.map(f => f.kind).sort();
    assert.deepEqual(kinds, ['select-collection', 'set-state-after-await', 'unique-key-in-build', 'unkeyed-stateful-item']);
    assert.ok(report.findings.every(f => f.evidence === 'statically-inferred'));
    assert.deepEqual(Object.keys(report.project.packages), ['provider']);
    assert.equal(report.project.packages.provider.locked, null, 'no lockfile, so no resolved version is claimed');
    assert.equal(report.files.analysed, 2);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});
