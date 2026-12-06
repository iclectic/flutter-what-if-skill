import assert from 'node:assert/strict';
import { test } from 'node:test';
import { join } from 'node:path';
import { skillRoot } from '../helpers.mjs';

const engine = name => import(join(skillRoot, 'experiment-engine', `${name}.mjs`));
const { quantile, summarise, bootstrapMedianRatio, breakEven } = await engine('stats');
const { summariseBenchmark } = await engine('benchmark');
const { SeededRandom } = await engine('random');
const { paretoFront, weightedOrder } = await engine('pareto');
const { diffLines, hunks, unifiedDiff } = await engine('diff');

test('quantiles interpolate like R type 7', () => {
  assert.equal(quantile([1, 2, 3, 4], 0.5), 2.5);
  assert.equal(quantile([5], 0.9), 5);
  assert.ok(Number.isNaN(quantile([], 0.5)));
  assert.equal(summarise([1, 2, 3]).p90, undefined, 'no tail percentile from three samples');
  assert.ok('p90' in summarise(Array.from({ length: 20 }, (_, i) => i)));
});

test('seeded randomness and the bootstrap are reproducible', () => {
  const a = new SeededRandom(7);
  const b = new SeededRandom(7);
  assert.deepEqual(Array.from({ length: 5 }, () => a.nextInt(100)), Array.from({ length: 5 }, () => b.nextInt(100)));
  const shared = new SeededRandom(42);
  assert.deepEqual([shared.nextUint32(), shared.nextUint32(), shared.nextUint32()], [11355432, 2836018348, 476557059], 'same values as the Dart probe');
  const reference = [10, 11, 10.5, 10.2, 9.9, 10.1, 10.4];
  const candidate = reference.map(value => value * 0.5);
  const first = bootstrapMedianRatio(reference, candidate, { seed: 3 });
  assert.deepEqual(first, bootstrapMedianRatio(reference, candidate, { seed: 3 }));
  assert.ok(first.high < 1 && first.low <= first.ratio && first.ratio <= first.high);
});

const point = (x, low, high) => ({ x, ci: { low, high } });

test('break-even is only reported between two measured sizes', () => {
  const established = breakEven([point(4, 1.4, 1.6), point(16, 1.1, 1.3), point(64, 0.6, 0.8), point(256, 0.3, 0.4)]);
  assert.deepEqual(established, { established: true, between: [16, 64], reason: 'Slower at 16, reliably faster from 64 upwards.' });
});

test('break-even never extrapolates beyond the measured range', () => {
  const below = breakEven([point(4, 0.5, 0.8), point(16, 0.3, 0.5)]);
  assert.equal(below.established, false);
  assert.match(below.reason, /below the measured range/);
  const never = breakEven([point(4, 1.5, 2), point(16, 1.2, 1.4)]);
  assert.equal(never.established, false);
  assert.match(never.reason, /never reliably faster/);
  assert.equal(breakEven([]).established, false);
});

test('an interval that includes parity blocks a precise crossing', () => {
  const result = breakEven([point(4, 1.2, 1.4), point(16, 0.9, 1.1), point(64, 0.5, 0.7)]);
  assert.equal(result.established, false);
  assert.equal(result.upper, 64);
});

test('an inconsistent advantage is not a break-even', () => {
  const result = breakEven([point(4, 1.2, 1.4), point(16, 0.5, 0.7), point(64, 1.1, 1.3)]);
  assert.equal(result.established, false);
  assert.match(result.reason, /not consistent/);
});

const experiment = {
  variants: [{ id: 'scan', label: 'Scan' }, { id: 'index', label: 'Index' }],
  benchmark: { reference: 'scan', candidate: 'index', sizes: [4, 64], lookups: [1], seed: 1, operatingPoint: { n: 64, lookups: 1 } },
};
const raw = (equal = true) => ({
  unit: 'µs', samples: 5, mode: 'aot', dart: 'Dart', os: 'linux', processors: 4,
  results: [
    { n: 4, lookups: 1, batchesPerSample: 10, checksumsEqual: true, reference: [1, 1, 1, 1, 1], candidate: [2, 2, 2, 2, 2] },
    { n: 64, lookups: 1, batchesPerSample: 10, checksumsEqual: equal, reference: [4, 4.1, 3.9, 4, 4], candidate: [1, 1.1, 0.9, 1, 1] },
  ],
});

test('benchmark summaries report the operating point from measured data only', () => {
  const summary = summariseBenchmark(raw(), experiment, { command: 'rerun' });
  assert.equal(summary.kind, 'measured');
  assert.equal(summary.series.length, 1);
  assert.deepEqual(summary.series[0].points.map(p => p.x), [4, 64]);
  assert.equal(summary.comparisons.index.significant, true);
  assert.equal(summary.comparisons.index.baseline, 4);
  assert.equal(summary.comparisons.index.value, 1);
  assert.equal(summary.series[0].breakEven.established, true);
});

test('timings of implementations that disagree are not compared', () => {
  const summary = summariseBenchmark(raw(false), experiment);
  assert.deepEqual(summary.comparisons, {});
  assert.deepEqual(summary.checksumMismatches, ['n=64, k=1']);
});

test('the Pareto front keeps every non-dominated variant', () => {
  const rows = [
    { id: 'a', values: { builds: 1, complexity: 3 } },
    { id: 'b', values: { builds: 2, complexity: 1 } },
    { id: 'c', values: { builds: 3, complexity: 3 } },
    { id: 'd', values: { builds: NaN, complexity: 0 } },
  ];
  assert.deepEqual(paretoFront(rows, ['builds', 'complexity']), ['a', 'b']);
  assert.deepEqual(weightedOrder(rows.slice(0, 3), { builds: 1, complexity: 0 }), ['a', 'b', 'c']);
  assert.deepEqual(weightedOrder(rows.slice(0, 3), { builds: 0, complexity: 1 }), ['b', 'a', 'c']);
});

test('line diffs are exact', () => {
  const lines = diffLines('a\nb\nc', 'a\nB\nc\nd');
  assert.deepEqual(lines.map(l => `${l.kind[0]}${l.text}`), ['sa', 'rb', 'aB', 'sc', 'ad']);
  assert.equal(hunks(diffLines('1\n2\n3\n4\n5\n6\n7\n8\n9', '1\n2\n3\n4\nX\n6\n7\n8\n9'), 1)[0].length, 4);
  assert.match(unifiedDiff('a\n', 'b\n', 'old.dart', 'new.dart'), /^--- old\.dart\n\+\+\+ new\.dart/);
  assert.throws(() => diffLines('x\n'.repeat(3000), 'y\n'.repeat(3000)), /too large/);
});
