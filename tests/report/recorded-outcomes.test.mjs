// The README and gallery describe these results. If a re-recording changes
// any of them, the documentation must change with it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { recorded } from '../helpers.mjs';

const expected = {
  'state-ownership': { 'child-owned': 'behavioural-regression', 'parent-notifier': 'improvement-with-tradeoffs', 'stable-sibling': 'improvement-with-tradeoffs' },
  'provider-subscription': { 'select-count': 'verified-improvement', 'select-mutable-list': 'behavioural-regression', 'select-immutable-list': 'improvement-with-tradeoffs', 'consumer-child': 'improvement-with-tradeoffs' },
  'keys-identity': { 'value-key': 'verified-improvement', 'object-key': 'behavioural-regression', 'unique-key': 'behavioural-regression', 'index-key': 'no-meaningful-improvement' },
  'async-race': { 'mounted-guard': 'partial-improvement', 'latest-token': 'improvement-with-tradeoffs' },
  'break-even': { 'map-index': 'performance-regression' },
  'refactoring-counterexample': { 'map-index': 'behavioural-regression', 'map-index-first-wins': 'inconclusive' },
  'architecture-comparison': { 'provider-select': 'verified-improvement', 'riverpod-watch': 'no-meaningful-improvement', 'riverpod-select': 'verified-improvement', 'bloc-builder': 'no-meaningful-improvement', 'bloc-selector': 'verified-improvement' },
  'rebuild-rendering': { 'const-column': 'verified-improvement', 'extracted-widget': 'performance-regression', 'repaint-boundary': 'no-meaningful-improvement', 'listview-builder': 'verified-improvement' },
};

for (const [id, outcomes] of Object.entries(expected)) {
  test(`${id}: recorded outcomes match the documentation`, () => {
    const record = recorded(id);
    assert.equal(record.run.status, 'executed');
    assert.ok(record.run.tests.length > 0 && record.run.tests.every(t => t.result === 'success'), 'every recorded test passed');
    for (const [variant, cls] of Object.entries(outcomes)) assert.equal(record.analysis.outcomes[variant].class, cls, variant);
  });
}

test('the break-even lab concludes that the original is preferable', () => {
  assert.equal(recorded('break-even').analysis.conclusion.class, 'original-preferable');
});

test('architecture and rendering labs conclude that alternatives are viable', () => {
  assert.equal(recorded('architecture-comparison').analysis.conclusion.class, 'alternatives-viable');
  assert.equal(recorded('rebuild-rendering').analysis.conclusion.class, 'alternatives-viable');
});

test('architecture and rendering recordings include parent-linked element trees', () => {
  for (const id of ['architecture-comparison', 'rebuild-rendering']) {
    const trace = Object.values(Object.values(recorded(id).traces)[0])[0];
    assert.ok(trace.steps[0].observations.tree?.length, `${id} tree`);
    assert.ok(trace.steps.some(step => step.events.some(event => event.type === 'build' && event.parent != null)), `${id} parent`);
  }
});

test('counterexamples are minimal and their regression tests were verified', () => {
  for (const id of ['async-race', 'refactoring-counterexample']) {
    const { counterexample } = recorded(id).artifacts;
    assert.equal(counterexample.found, true, id);
    assert.ok(counterexample.minimal.sequence.length < counterexample.original.length, id);
    assert.equal(counterexample.minimal.oneMinimal, true, id);
    const verification = recorded(id).artifacts.regressionVerification;
    assert.ok(verification.length && verification.every(v => v.confirmed), id);
  }
});
