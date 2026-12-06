import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fixtures, readJson, recorded, recordedIds, skillRoot } from '../helpers.mjs';

const { validateEvidence, validateExperiment } = await import(join(skillRoot, 'scripts', 'validate.mjs'));
const { scaffold } = await import(join(skillRoot, 'scripts', 'new-experiment.mjs'));
const { insideDirectory } = await import(join(skillRoot, 'scripts', 'inspect-project.mjs'));
const { isolatePackage, fingerprint } = await import(join(skillRoot, 'experiment-engine', 'node', 'isolate.mjs'));
const { collectSources } = await import(join(skillRoot, 'experiment-engine', 'node', 'evidence.mjs'));

const node = (script, args, options = {}) => spawnSync(process.execPath, [join(skillRoot, 'scripts', script), ...args], { encoding: 'utf8', ...options });
const temp = prefix => {
  const dir = mkdtempSync(join(os.tmpdir(), prefix));
  test.after?.(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
};

test('every shipped experiment validates without warnings', () => {
  for (const id of recordedIds) {
    const { errors, warnings } = validateExperiment(readJson(join(skillRoot, 'labs', 'experiments', `${id}.json`)));
    assert.deepEqual(errors, [], id);
    assert.deepEqual(warnings, [], id);
  }
});

test('path traversal and dangling references are rejected', () => {
  const traversal = validateExperiment(readJson(join(fixtures, 'malicious', 'experiment-path-traversal.json')));
  assert.ok(traversal.errors.some(e => e.includes('variants[0].files[0]')));
  assert.ok(traversal.errors.some(e => e.includes('variants[1].files[0]')));
  assert.ok(traversal.errors.some(e => e.startsWith('$.test')));
  const references = validateExperiment(readJson(join(fixtures, 'malicious', 'experiment-bad-references.json')));
  assert.ok(references.errors.some(e => e.includes('references[0].url')));
  const fixed = readJson(join(fixtures, 'malicious', 'experiment-bad-references.json'));
  fixed.references = [];
  const crossErrors = validateExperiment(fixed).errors.join('\n');
  for (const expected of ['Duplicate variant', 'Baseline "missing"', 'unknown contract "no-such-contract"', 'needs an expected value', 'unknown node', 'must state the evidence needed']) {
    assert.ok(crossErrors.includes(expected), expected);
  }
});

test('every recorded evidence file is consistent with the current engine', async () => {
  for (const id of recordedIds) {
    const { errors, warnings } = await validateEvidence(recorded(id));
    assert.deepEqual(errors, [], id);
    assert.deepEqual(warnings, [], id);
  }
});

test('tampered or contradictory evidence is detected', async () => {
  const tampered = recorded('state-ownership');
  tampered.sources[0].content += '\n// edited after recording';
  assert.match((await validateEvidence(tampered)).errors.join(), /does not match its recorded SHA-256/);

  const claimsRun = recorded('state-ownership');
  claimsRun.run.status = 'not-executed';
  assert.match((await validateEvidence(claimsRun)).errors.join(), /not executed but carries traces/);

  const promoted = recorded('keys-identity');
  promoted.analysis.outcomes['index-key'] = { class: 'verified-improvement', reasons: [] };
  assert.match((await validateEvidence(promoted)).warnings.join(), /current engine derives no-meaningful-improvement/);

  const noTraces = recorded('keys-identity');
  noTraces.traces = {};
  assert.match((await validateEvidence(noTraces)).errors.join(), /executed but has no traces/);
});

test('validate exits non-zero for invalid input and under --strict warnings', () => {
  const dir = temp('what-if-validate-');
  const promoted = recorded('keys-identity');
  promoted.analysis.outcomes['index-key'].class = 'verified-improvement';
  writeFileSync(join(dir, 'promoted.json'), JSON.stringify(promoted));
  writeFileSync(join(dir, 'garbage.json'), '{"schema": "other"}');
  assert.equal(node('validate.mjs', [join(dir, 'promoted.json')]).status, 0);
  assert.equal(node('validate.mjs', [join(dir, 'promoted.json'), '--strict']).status, 1);
  const garbage = node('validate.mjs', [join(dir, 'garbage.json')]);
  assert.equal(garbage.status, 1);
  assert.match(garbage.stdout, /Unknown schema/);
});

test('the scaffold writes only into a workspace outside the project and never overwrites', () => {
  const project = temp('what-if-project-');
  const workspace = temp('what-if-workspace-');
  const options = { id: 'lift-state', title: 'Lift "state"', question: 'What if?', variants: 'original,lifted', workspace, project };
  const created = scaffold(options);
  assert.ok(created.includes('what_if/experiments/lift-state.json'));
  const experiment = readJson(join(workspace, 'what_if/experiments/lift-state.json'));
  assert.equal(experiment.title, 'Lift "state"');
  assert.deepEqual(validateExperiment(experiment).errors, []);
  assert.throws(() => scaffold(options), /already exists/);
  assert.throws(() => scaffold({ ...options, id: 'other', workspace: join(project, 'inner') }), /inside the original project/);
  assert.throws(() => scaffold({ ...options, id: '../escape' }), /--id/);
  assert.throws(() => scaffold({ ...options, id: 'x', variants: 'only-one' }), /baseline and at least one candidate/);
  assert.throws(() => scaffold({ ...options, id: 'y', variants: 'a,a' }), /unique/);
});

test('isolation copies the package, skips links and leaves the original untouched', () => {
  const pkg = temp('what-if-pkg-');
  const outside = temp('what-if-outside-');
  writeFileSync(join(outside, 'secret.txt'), 'secret');
  writeFileSync(join(pkg, 'pubspec.yaml'), 'name: pkg\ndependencies:\n  probe:\n    path: ../probe\n');
  mkdirSync(join(pkg, 'lib'));
  writeFileSync(join(pkg, 'lib', 'main.dart'), 'void main() {}');
  spawnSync('ln', ['-s', outside, join(pkg, 'lib', 'escape')]);
  const before = fingerprint(pkg);
  const isolation = isolatePackage(pkg, { label: 'test' });
  try {
    assert.notEqual(isolation.packageDir, pkg);
    assert.ok(existsSync(join(isolation.packageDir, 'lib', 'main.dart')));
    assert.equal(existsSync(join(isolation.packageDir, 'lib', 'escape')), false);
    assert.deepEqual(isolation.skippedLinks, ['lib/escape']);
    assert.match(readFileSync(join(isolation.packageDir, 'pubspec.yaml'), 'utf8'), new RegExp(`path: "${join(pkg, '..', 'probe').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`));
    writeFileSync(join(isolation.packageDir, 'lib', 'main.dart'), 'changed');
    assert.equal(fingerprint(pkg), before);
    assert.equal(readFileSync(join(pkg, 'lib', 'main.dart'), 'utf8'), 'void main() {}');
  } finally {
    isolation.cleanup();
  }
});

test('evidence never collects sources through links that leave the package', () => {
  const pkg = temp('what-if-src-');
  const outside = temp('what-if-src-outside-');
  writeFileSync(join(outside, 'secret.dart'), '// secret');
  mkdirSync(join(pkg, 'lib'));
  writeFileSync(join(pkg, 'lib', 'a.dart'), '// a');
  spawnSync('ln', ['-s', join(outside, 'secret.dart'), join(pkg, 'lib', 'b.dart')]);
  const sources = collectSources({ variants: [{ files: ['lib/a.dart', 'lib/b.dart'] }] }, pkg);
  assert.deepEqual(sources.map(s => s.path), ['lib/a.dart']);
});

test('project inspection refuses to write inside the project', () => {
  assert.equal(insideDirectory('/a/b/c.json', '/a/b'), true);
  assert.equal(insideDirectory('/a/bc.json', '/a/b'), false);
  assert.equal(insideDirectory('/a/b', '/a/b'), true);
  const project = join(fixtures, 'projects', 'hostile_app');
  const result = node('inspect-project.mjs', [project, '--out', join(project, 'analysis.json')]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Refusing to write inside the inspected project/);
  assert.equal(existsSync(join(project, 'analysis.json')), false);
});

test('report and gallery command lines reject unknown input', () => {
  assert.equal(node('report.mjs', ['--lab', 'no-such-lab']).status, 1);
  assert.equal(node('report.mjs', ['--bogus']).status, 1);
  const dir = temp('what-if-gallery-');
  const result = node('gallery.mjs', ['--out', dir]);
  assert.equal(result.status, 0, result.stderr);
  for (const id of recordedIds) assert.ok(existsSync(join(dir, 'labs', `${id}.html`)), id);
  assert.ok(existsSync(join(dir, 'index.html')) && existsSync(join(dir, 'laboratory.html')) && existsSync(join(dir, '.nojekyll')));
});

const { createWorkspace, addProbe } = await import(join(skillRoot, 'scripts', 'isolate.mjs'));
const { proposePatch } = await import(join(skillRoot, 'scripts', 'patch.mjs'));

test('a workspace is a copy with the probe added, created outside the project', () => {
  const project = temp('what-if-app-');
  writeFileSync(join(project, 'pubspec.yaml'), 'name: app\ndependencies:\n  flutter:\n    sdk: flutter\n');
  mkdirSync(join(project, 'lib'));
  writeFileSync(join(project, 'lib', 'main.dart'), 'void main() {}\n');
  const before = fingerprint(project);
  const into = join(temp('what-if-ws-'), 'ws');
  const manifest = createWorkspace(project, into);
  assert.equal(fingerprint(project), before);
  assert.match(readFileSync(join(manifest.workspace, 'pubspec.yaml'), 'utf8'), /dev_dependencies:\n  what_if_probe:\n    path: ".*probe"/);
  assert.equal(readJson(join(manifest.workspace, '.what-if-workspace.json')).original, manifest.original);
  assert.throws(() => createWorkspace(project, join(project, 'nested')), /outside the original project/);
  assert.throws(() => createWorkspace(project, into), /not empty/);
  assert.equal(addProbe('dev_dependencies:\n  what_if_probe: any\n'), 'dev_dependencies:\n  what_if_probe: any\n');
});

test('patches are proposed outside the project and apply cleanly with git', () => {
  const project = temp('what-if-patch-');
  const git = (...args) => spawnSync('git', ['-C', project, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { encoding: 'utf8' });
  git('init', '-q');
  mkdirSync(join(project, 'lib'));
  writeFileSync(join(project, 'lib', 'a.dart'), 'one\ntwo\nthree\n');
  git('add', '.');
  git('commit', '-qm', 'init');
  const scratch = temp('what-if-patch-out-');
  writeFileSync(join(scratch, 'candidate.dart'), 'one\n2\nthree\nfour');
  const result = proposePatch({ project, file: 'lib/a.dart', candidate: join(scratch, 'candidate.dart'), out: join(scratch, 'change.patch') });
  assert.equal(readFileSync(join(project, 'lib', 'a.dart'), 'utf8'), 'one\ntwo\nthree\n', 'nothing applied');
  assert.equal(result.uncommittedChanges, false);
  assert.equal(git('apply', '--check', result.patch).status, 0);
  git('apply', result.patch);
  assert.equal(readFileSync(join(project, 'lib', 'a.dart'), 'utf8'), 'one\n2\nthree\nfour');
  assert.throws(() => proposePatch({ project, file: '../escape.dart', candidate: join(scratch, 'candidate.dart'), out: join(scratch, 'x.patch') }), /not a file inside the project/);
  assert.throws(() => proposePatch({ project, file: 'lib/a.dart', candidate: join(scratch, 'candidate.dart'), out: join(project, 'x.patch') }), /outside the project/);
});
