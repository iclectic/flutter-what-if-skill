// Turns raw benchmark samples into the summary the report and the outcome
// classification use. Nothing here is estimated: every point is a measured
// size, and break-even claims follow the rule in stats.mjs.

import { breakEven, bootstrapMedianRatio, summarise } from './stats.mjs';

export function summariseBenchmark(raw, experiment, { command } = {}) {
  const spec = experiment.benchmark;
  const label = id => experiment.variants.find(variant => variant.id === id)?.label ?? id;
  const byLookups = new Map();
  for (const result of raw.results) {
    if (!byLookups.has(result.lookups)) byLookups.set(result.lookups, []);
    byLookups.get(result.lookups).push(result);
  }
  const series = [...byLookups.entries()].sort(([a], [b]) => a - b).map(([lookups, results]) => {
    const points = results.sort((a, b) => a.n - b.n).map(result => ({
      x: result.n,
      batchesPerSample: result.batchesPerSample,
      checksumsEqual: result.checksumsEqual,
      reference: summarise(result.reference),
      candidate: summarise(result.candidate),
      ci: bootstrapMedianRatio(result.reference, result.candidate, { seed: spec.seed ?? 1 }),
    }));
    return {
      id: `lookups-${lookups}`,
      label: `${lookups} lookup${lookups === 1 ? '' : 's'} per edit`,
      lookups,
      points,
      breakEven: breakEven(points),
    };
  });

  const operating = series.find(serie => serie.lookups === spec.operatingPoint.lookups)?.points.find(point => point.x === spec.operatingPoint.n);
  const comparisons = {};
  // Timings of implementations that computed different results are not comparable.
  if (operating && operating.checksumsEqual !== false) {
    const significant = operating.ci.high < 1 || operating.ci.low > 1;
    comparisons[spec.candidate] = {
      label: `Median time per batch at ${spec.operatingPoint.n} products and ${spec.operatingPoint.lookups} lookups per edit`,
      direction: 'lower',
      baseline: round(operating.reference.median),
      value: round(operating.candidate.median),
      significant,
    };
  }
  const mismatched = raw.results.filter(result => !result.checksumsEqual).map(result => `n=${result.n}, k=${result.lookups}`);
  return {
    schema: 'what-if/benchmark@1',
    kind: 'measured',
    title: spec.title,
    description: spec.description,
    unit: raw.unit,
    samples: raw.samples,
    variants: { reference: label(spec.reference), candidate: label(spec.candidate) },
    operatingPoint: spec.operatingPoint,
    series,
    comparisons,
    checksumMismatches: mismatched,
    method: `Dart ${raw.mode.toUpperCase()} executable. Each sample times a calibrated number of batches (one edit, then k lookups of seeded random ids) for both implementations, alternating which runs first. ${raw.samples} samples per point after a warm-up run. Ratios are candidate ÷ reference medians with 2,000-resample percentile bootstrap intervals.`,
    environment: `${raw.dart} · ${raw.os} · ${raw.processors} logical processors`,
    rerun: command,
  };
}

const round = value => Math.round(value * 1000) / 1000;
