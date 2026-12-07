import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseIntList, rerunCommand } from '../../flutter-what-if/experiment-engine/rerun.mjs';

test('parseIntList keeps unique positive integers in order', () => {
  assert.deepEqual(parseIntList('4096, 4, 4, 256'), [4, 256, 4096]);
  assert.deepEqual(parseIntList([16, 0, -1, 16, 8]), [8, 16]);
});

test('rerunCommand rewrites flags and does not invent a result', () => {
  assert.equal(
    rerunCommand({ lab: 'break-even', sizes: '4, 512', lookups: [1, 4], samples: 21 }),
    'node scripts/run.mjs --lab break-even --sizes 4,512 --lookups 1,4 --samples 21',
  );
});

test('rerunCommand omits empty lists and rejects a malformed laboratory id', () => {
  assert.equal(rerunCommand({ lab: 'break-even' }), 'node scripts/run.mjs --lab break-even');
  assert.throws(() => rerunCommand({ lab: '../evil', sizes: [4] }), /laboratory id/i);
});

test('parseIntList drops non-integers and zeros', () => {
  assert.deepEqual(parseIntList('4, foo, 16.5, 0, 8'), [4, 8]);
  assert.deepEqual(parseIntList(''), []);
});
