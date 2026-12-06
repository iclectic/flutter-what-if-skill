import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { inflateRawSync } from 'node:zlib';
import { buildPackage, checkSkill, skillFiles, zip } from '../../tools/package.mjs';

test('the skill passes the packaging checks', () => {
  assert.deepEqual(checkSkill().problems, []);
});

test('packaging excludes build outputs and caches', () => {
  const files = skillFiles();
  assert.ok(files.includes('SKILL.md'));
  assert.ok(files.includes('compatibility.json'));
  assert.ok(!files.some(file => /(^|\/)(\.dart_tool|build|node_modules)\//.test(file)), 'no caches or build directories');
});

test('the archive is deterministic and its entries round-trip', () => {
  const entries = [{ name: 'a/one.txt', data: Buffer.from('hello '.repeat(50)) }, { name: 'a/two.bin', data: Buffer.from([1, 2, 3]) }];
  const first = zip(entries);
  assert.deepEqual(zip(entries), first);
  const deflated = first.subarray(30 + 'a/one.txt'.length, 30 + 'a/one.txt'.length + first.readUInt32LE(18));
  assert.equal(first.readUInt16LE(8), 8);
  assert.equal(inflateRawSync(deflated).toString(), 'hello '.repeat(50));
  assert.equal(first.readUInt32LE(first.length - 22), 0x06054b50);
  assert.equal(first.readUInt16LE(first.length - 12), 2);
});

test('buildPackage writes a folder and a ZIP with the same files', () => {
  const out = mkdtempSync(join(os.tmpdir(), 'what-if-package-'));
  try {
    const result = buildPackage(out);
    assert.equal(result.files, skillFiles().length);
    assert.equal(readFileSync(join(result.folder, 'SKILL.md'), 'utf8'), readFileSync(join(import.meta.dirname, '..', '..', 'flutter-what-if', 'SKILL.md'), 'utf8'));
    assert.equal(readFileSync(result.zip).readUInt16LE(result.bytes - 12), result.files);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});
