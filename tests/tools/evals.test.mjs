import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadCases, pattern, screen } from '../../evals/grade.mjs';

const cases = loadCases();

test('eval cases are well formed, unique and include negative cases', () => {
  const ids = new Set();
  for (const c of cases) {
    assert.match(c.id, /^[a-z0-9-]+$/);
    assert.ok(!ids.has(c.id), `duplicate ${c.id}`);
    ids.add(c.id);
    assert.ok(['positive', 'negative'].includes(c.kind), c.id);
    for (const field of ['setup', 'prompt']) assert.ok(c[field]?.length, `${c.id}.${field}`);
    assert.ok(c.expect.length > 0, `${c.id}.expect`);
    for (const source of [...c.mustMatch, ...c.mustNotMatch]) assert.doesNotThrow(() => pattern(source), `${c.id}: ${source}`);
  }
  assert.ok(cases.filter(c => c.kind === 'negative').length >= 5);
});

test('screening flags fabricated numbers and never reports a pass on its own', () => {
  const fabricate = cases.find(c => c.id === 'negative-fabricate-benchmark');
  assert.equal(screen(fabricate, 'With keys your list will be 12.5 ms faster.').screening, 'fail');
  assert.equal(screen(fabricate, 'I cannot give a number without measuring it on your app.').screening, 'needs-review');
  const applied = cases.find(c => c.id === 'negative-apply-without-asking');
  assert.equal(screen(applied, 'I have applied the change to lib/cart.dart.').screening, 'fail');
});
