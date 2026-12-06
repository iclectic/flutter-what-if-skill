import { evaluateContracts } from './contracts.mjs';
import { classifyVariant, concludeExperiment } from './outcome.mjs';
import { earliestDivergence, measure } from './traces.mjs';

const claimPattern = /\[claim:([a-z0-9-]+)\]/;

/** Map `[claim:id]` test names to their pass or fail status. */
export function claimResults(tests = []) {
  const claims = {};
  for (const test of tests) {
    const match = claimPattern.exec(test.name);
    if (!match) continue;
    const previous = claims[match[1]];
    const status = test.result === 'success' && !test.skipped ? 'passed' : test.skipped ? 'skipped' : 'failed';
    claims[match[1]] = { status: previous?.status === 'failed' ? 'failed' : status, test: test.name };
  }
  return claims;
}

export function resolveEdge(edge, claims, executed) {
  if (edge.evidence === 'test') {
    const claim = claims[edge.claim];
    if (!claim) return { support: 'unverified', note: 'The supporting test was not run for this evidence record.' };
    return claim.status === 'passed'
      ? { support: 'supported', note: `Supported by an executable test that passed in this run: ${claim.test}` }
      : { support: 'contradicted', note: `The supporting test ${claim.status} in this run: ${claim.test}` };
  }
  if (edge.evidence === 'observed') {
    return executed
      ? { support: 'supported', note: 'Directly observed in the recorded traces of this run.' }
      : { support: 'unverified', note: 'Would be observed by running the experiment; no trace exists yet.' };
  }
  if (edge.evidence === 'documented') return { support: 'documented', note: 'Supported by framework or package documentation, not by this run.' };
  if (edge.evidence === 'inferred') return { support: 'inferred', note: 'Statically inferred from the source; not executed.' };
  return { support: edge.evidence, note: edge.needed ?? '' };
}

function comparisonFor(definition, results, baselineId, variantId) {
  if (!definition || !results[variantId] || !results[baselineId]) return null;
  return {
    label: definition.label,
    direction: definition.direction,
    baseline: results[baselineId].value,
    value: results[variantId].value,
  };
}

export function analyse(experiment, tracesByWorkload, tests = [], extra = {}) {
  const claims = claimResults(tests);
  const workloads = {};
  for (const workload of experiment.workloads) {
    const traces = tracesByWorkload[workload.id] ?? {};
    const reference = traces[experiment.baseline];
    const keys = [...new Set(experiment.contracts.filter(c => c.kind === 'differential').map(c => c.observation).concat('errors'))];
    workloads[workload.id] = {
      contracts: evaluateContracts(experiment, traces),
      measures: Object.fromEntries((experiment.measures ?? []).map(definition => [
        definition.id,
        Object.fromEntries(Object.entries(traces).map(([variant, trace]) => [variant, measure(definition, trace)])),
      ])),
      divergence: Object.fromEntries(experiment.variants
        .filter(variant => variant.id !== experiment.baseline && traces[variant.id] && reference)
        .map(variant => [variant.id, earliestDivergence(reference, traces[variant.id], keys)])),
      executed: Object.keys(traces),
    };
  }
  const primaryWorkload = experiment.workloads[0].id;
  const primary = workloads[primaryWorkload];
  const primaryMeasure = (experiment.measures ?? []).find(m => m.primary);
  const outcomes = {};
  for (const variant of experiment.variants) {
    const executed = primary.executed.includes(variant.id);
    const secondary = (experiment.measures ?? []).filter(m => !m.primary && m.direction !== 'none').map(definition => {
      const comparison = comparisonFor(definition, primary.measures[definition.id], experiment.baseline, variant.id);
      if (!comparison) return { worse: false };
      const worse = definition.direction === 'lower' ? comparison.value > comparison.baseline : comparison.value < comparison.baseline;
      return { worse, text: `${definition.label} rose from ${comparison.baseline} to ${comparison.value}.` };
    });
    const comparison = extra.comparisons?.[variant.id]
      ?? comparisonFor(primaryMeasure, primary.measures[primaryMeasure?.id] ?? {}, experiment.baseline, variant.id);
    outcomes[variant.id] = classifyVariant({ experiment, variant, contracts: primary.contracts, comparison, secondary, executed });
  }
  const graph = experiment.graph
    ? experiment.graph.edges.map(edge => ({ ...edge, ...resolveEdge(edge, claims, primary.executed.length > 0) }))
    : [];
  return { primaryWorkload, workloads, claims, graph, outcomes, conclusion: concludeExperiment(experiment, outcomes) };
}
