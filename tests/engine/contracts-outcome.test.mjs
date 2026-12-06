import assert from 'node:assert/strict';
import { test } from 'node:test';
import { join } from 'node:path';
import { skillRoot } from '../helpers.mjs';

const { evaluateContracts } = await import(join(skillRoot, 'experiment-engine', 'contracts.mjs'));
const { classifyVariant, concludeExperiment, listText } = await import(join(skillRoot, 'experiment-engine', 'outcome.mjs'));
const { analyse, combineContracts } = await import(join(skillRoot, 'experiment-engine', 'analyse.mjs'));

const step = (index, id, visible, extra = {}) => ({
  index, id, label: id, events: extra.events ?? [], observations: { errors: extra.errors ?? [], visible, ...extra.observations },
});
const trace = (variant, steps) => ({ schema: 'what-if/trace@1', experiment: 'x', variant, workload: 'standard', capture: { mechanism: 't', mode: 'test', scope: 's' }, steps });

const experiment = {
  id: 'x', baseline: 'base',
  variants: [{ id: 'base', label: 'Base' }, { id: 'same', label: 'Same' }, { id: 'diff', label: 'Diff' }, { id: 'intended', label: 'Intended', intendedChanges: ['visible'] }],
  workloads: [{ id: 'standard', label: 'S', interactions: [] }],
  contracts: [
    { id: 'visible', title: 'Visible text matches', kind: 'differential', observation: 'visible', essential: true },
    { id: 'no-errors', title: 'No errors', kind: 'no-errors', essential: true },
    { id: 'positive', title: 'Count is positive', kind: 'property', observation: 'count', expect: true, essential: false },
  ],
};

const traces = {
  base: trace('base', [step(0, 'mount', ['a']), step(1, 'tap', ['b'])]),
  same: trace('same', [step(0, 'mount', ['a']), step(1, 'tap', ['b'])]),
  diff: trace('diff', [step(0, 'mount', ['a']), step(1, 'tap', ['c'], { errors: ['boom'] })]),
  intended: trace('intended', [step(0, 'mount', ['a']), step(1, 'tap', ['z'])]),
};

test('differential contracts compare every step with the baseline', () => {
  const [visible, errors] = evaluateContracts(experiment, traces);
  assert.equal(visible.results.base.status, 'not-applicable');
  assert.equal(visible.results.same.status, 'passed');
  assert.equal(visible.results.diff.status, 'failed');
  assert.equal(visible.results.intended.status, 'failed');
  assert.equal(visible.results.intended.intended, true);
  assert.equal(errors.results.diff.status, 'failed');
  assert.equal(errors.results.same.status, 'passed');
});

test('a property never observed is not tested rather than passed', () => {
  const positive = evaluateContracts(experiment, traces)[2];
  assert.equal(positive.results.same.status, 'not-tested');
});

test('a missing trace is inconclusive, and an unexecuted workload is not tested', () => {
  const partial = evaluateContracts(experiment, { base: traces.base });
  assert.equal(partial[0].results.same.status, 'inconclusive');
  const none = evaluateContracts(experiment, {});
  assert.ok(none.every(contract => Object.values(contract.results).every(result => result.status === 'not-tested')));
});

test('combined results keep the most severe status across workloads', () => {
  const workloads = {
    standard: { executed: ['base', 'same'], contracts: evaluateContracts(experiment, { base: traces.base, same: traces.same }) },
    counterexample: { executed: ['base', 'same'], contracts: evaluateContracts(experiment, { base: traces.base, same: { ...traces.diff, variant: 'same' } }) },
  };
  const combined = combineContracts(experiment, workloads);
  assert.equal(combined[0].results.same.status, 'failed');
  assert.equal(combined[0].results.same.workload, 'counterexample');
});

const base = { experiment: { ...experiment, contracts: experiment.contracts.slice(0, 2) }, executed: true };
const results = (variant, statuses) => base.experiment.contracts.map((contract, index) => ({
  id: contract.id, results: { base: { status: statuses.base[index] }, [variant]: { status: statuses.variant[index], detail: 'detail' } },
}));
const measure = (baseline, value, extra = {}) => ({ baseline, value, direction: 'lower', label: 'Builds', ...extra });

test('the baseline is always the reference', () => {
  assert.equal(classifyVariant({ ...base, variant: { id: 'base' }, contracts: [] }).class, 'reference');
});

test('a variant that was not executed is never classified from assumptions', () => {
  const outcome = classifyVariant({ ...base, executed: false, variant: { id: 'same' }, contracts: [], comparison: measure(3, 0) });
  assert.equal(outcome.class, 'insufficient-environment');
});

test('breaking a contract the baseline passes is a regression whatever the measure says', () => {
  const outcome = classifyVariant({ ...base, variant: { id: 'v' }, contracts: results('v', { base: ['passed', 'passed'], variant: ['failed', 'passed'] }), comparison: measure(10, 1) });
  assert.equal(outcome.class, 'behavioural-regression');
  assert.match(outcome.reasons.join(' '), /does not offset a broken essential contract/);
});

test('fewer builds with every contract passing is a verified improvement', () => {
  const contracts = results('v', { base: ['passed', 'passed'], variant: ['passed', 'passed'] });
  assert.equal(classifyVariant({ ...base, variant: { id: 'v' }, contracts, comparison: measure(10, 4) }).class, 'verified-improvement');
  assert.equal(classifyVariant({ ...base, variant: { id: 'v', costs: ['More code'] }, contracts, comparison: measure(10, 4) }).class, 'improvement-with-tradeoffs');
  assert.equal(classifyVariant({ ...base, variant: { id: 'v' }, contracts, comparison: measure(10, 10) }).class, 'no-meaningful-improvement');
  assert.equal(classifyVariant({ ...base, variant: { id: 'v' }, contracts, comparison: measure(10, 12) }).class, 'performance-regression');
});

test('a difference within measurement variability is not an improvement', () => {
  const contracts = results('v', { base: ['passed', 'passed'], variant: ['passed', 'passed'] });
  assert.equal(classifyVariant({ ...base, variant: { id: 'v' }, contracts, comparison: measure(10, 4, { significant: false }) }).class, 'no-meaningful-improvement');
});

test('unknown essential results prevent any equivalence claim', () => {
  const contracts = results('v', { base: ['passed', 'passed'], variant: ['inconclusive', 'passed'] });
  assert.equal(classifyVariant({ ...base, variant: { id: 'v' }, contracts, comparison: measure(10, 4) }).class, 'equivalence-not-established');
});

test('fixing some baseline failures but not all is a partial improvement', () => {
  const contracts = results('v', { base: ['failed', 'failed'], variant: ['passed', 'failed'] });
  assert.equal(classifyVariant({ ...base, variant: { id: 'v' }, contracts }).class, 'partial-improvement');
  const all = results('v', { base: ['failed', 'passed'], variant: ['passed', 'passed'] });
  assert.equal(classifyVariant({ ...base, variant: { id: 'v' }, contracts: all }).class, 'verified-improvement');
  assert.equal(classifyVariant({ ...base, variant: { id: 'v' }, contracts: all, comparison: measure(1, 3) }).class, 'improvement-with-tradeoffs');
});

test('matching behaviour without any measure claims no benefit', () => {
  const contracts = results('v', { base: ['passed', 'passed'], variant: ['passed', 'passed'] });
  const outcome = classifyVariant({ ...base, variant: { id: 'v' }, contracts });
  assert.equal(outcome.class, 'inconclusive');
  assert.match(outcome.reasons.at(-1), /no benefit is claimed/);
});

test('the conclusion can and does prefer the original', () => {
  const exp = { variants: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }] };
  const conclusion = concludeExperiment(exp, { a: { class: 'reference' }, b: { class: 'performance-regression' } });
  assert.equal(conclusion.class, 'original-preferable');
  assert.equal(concludeExperiment(exp, { a: { class: 'reference' }, b: { class: 'insufficient-environment' } }).class, 'insufficient-environment');
  const viable = concludeExperiment(exp, { a: { class: 'reference' }, b: { class: 'verified-improvement', reasons: [] } });
  assert.equal(viable.class, 'alternatives-viable');
  assert.match(viable.text, /No trade-offs were recorded/);
});

test('lists read as English', () => {
  assert.equal(listText(['A']), 'A');
  assert.equal(listText(['A', 'B']), 'A and B');
  assert.equal(listText(['A', 'B', 'C']), 'A, B and C');
});

test('analysis of an unexecuted record concludes nothing', () => {
  const exp = { ...experiment, variants: experiment.variants.slice(0, 2), measures: [{ id: 'm', label: 'M', unit: 'u', direction: 'lower', primary: true }] };
  const analysis = analyse(exp, {}, []);
  assert.equal(analysis.outcomes.same.class, 'insufficient-environment');
  assert.equal(analysis.conclusion.class, 'insufficient-environment');
});
