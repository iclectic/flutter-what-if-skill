export const outcomeLabels = {
  reference: 'Reference implementation',
  'verified-improvement': 'Verified improvement within the tested scope',
  'behavioural-regression': 'Behavioural regression detected',
  'performance-regression': 'Regression in the measured scope',
  'no-meaningful-improvement': 'No meaningful improvement observed',
  'improvement-with-tradeoffs': 'Improvement with additional trade-offs',
  inconclusive: 'Inconclusive evidence',
  'insufficient-environment': 'Insufficient environment capabilities',
  'equivalence-not-established': 'Behavioural equivalence not established',
  'original-preferable': 'Original implementation preferable under tested conditions',
  'alternatives-viable': 'At least one alternative is viable under tested conditions',
};

export const evidenceClasses = {
  theoretical: 'Theoretical',
  documented: 'Documented',
  simulated: 'Simulated',
  static: 'Statically inferred',
  observed: 'Experimentally observed',
  measured: 'Benchmark measured',
  inconclusive: 'Inconclusive',
};

/**
 * Classify one variant. `comparison` describes the primary measure:
 * { baseline, value, direction, label, significant? } where `significant`
 * is only required for noisy measurements (benchmarks).
 */
export function classifyVariant({ experiment, variant, contracts, comparison, secondary = [], executed }) {
  const reasons = [];
  if (variant.id === experiment.baseline) return { class: 'reference', reasons: ['Every other variant is compared with this implementation.'] };
  if (!executed) {
    return { class: 'insufficient-environment', reasons: ['The variant was not executed, so no behavioural or measured evidence exists.'] };
  }
  const essential = experiment.contracts.filter(contract => contract.essential);
  const resultOf = contract => contracts.find(entry => entry.id === contract.id)?.results[variant.id];
  const regressions = essential.filter(contract => resultOf(contract)?.status === 'failed' && !resultOf(contract).intended);
  const unknown = essential.filter(contract => ['inconclusive', 'not-tested'].includes(resultOf(contract)?.status));
  const intended = experiment.contracts.filter(contract => resultOf(contract)?.intended);
  for (const contract of intended) reasons.push(`Intended behavioural change: “${contract.title}” differs from the baseline by design.`);
  if (regressions.length) {
    for (const contract of regressions) reasons.push(`Essential contract failed: “${contract.title}”. ${resultOf(contract).detail}`);
    if (comparison && comparison.value !== comparison.baseline) {
      reasons.push(`It changes ${comparison.label.toLowerCase()} from ${comparison.baseline} to ${comparison.value}, but a faster or narrower implementation that breaks an essential contract is not an improvement.`);
    }
    return { class: 'behavioural-regression', reasons };
  }
  if (unknown.length) {
    for (const contract of unknown) reasons.push(`Essential contract “${contract.title}” is ${resultOf(contract).status.replace('-', ' ')}.`);
    return { class: 'equivalence-not-established', reasons };
  }
  reasons.push('Every essential contract passed for the tested workload. A finite workload cannot prove equivalence for all inputs.');
  if (!comparison) return { class: 'inconclusive', reasons: [...reasons, 'No primary measurement was available.'] };
  const delta = comparison.value - comparison.baseline;
  const better = comparison.direction === 'higher' ? delta > 0 : delta < 0;
  const worse = comparison.direction === 'higher' ? delta < 0 : delta > 0;
  if (comparison.significant === false) {
    reasons.push(`The difference in ${comparison.label.toLowerCase()} is within measurement variability.`);
    return { class: 'no-meaningful-improvement', reasons };
  }
  if (worse) {
    reasons.push(`${comparison.label} rose from ${comparison.baseline} to ${comparison.value}.`);
    return { class: 'performance-regression', reasons };
  }
  if (!better) {
    reasons.push(`${comparison.label} is unchanged (${comparison.value}).`);
    return { class: 'no-meaningful-improvement', reasons };
  }
  reasons.push(`${comparison.label} fell from ${comparison.baseline} to ${comparison.value}.`);
  const costs = [...(variant.costs ?? []), ...secondary.filter(item => item.worse).map(item => item.text)];
  if (costs.length) {
    for (const cost of costs) reasons.push(`Trade-off: ${cost}`);
    return { class: 'improvement-with-tradeoffs', reasons };
  }
  return { class: 'verified-improvement', reasons };
}

export const listText = items => items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;

export function concludeExperiment(experiment, outcomes) {
  const viable = experiment.variants.filter(variant =>
    ['verified-improvement', 'improvement-with-tradeoffs'].includes(outcomes[variant.id]?.class));
  if (!viable.length) {
    const executed = Object.values(outcomes).some(outcome => outcome.class !== 'insufficient-environment' && outcome.class !== 'reference');
    return executed
      ? { class: 'original-preferable', viable: [], text: 'No alternative both preserved the essential contracts and improved the primary measure, so the original implementation remains preferable under the tested conditions.' }
      : { class: 'insufficient-environment', viable: [], text: 'No alternative was executed. Run the experiment where Flutter is available before drawing a conclusion.' };
  }
  return {
    class: 'alternatives-viable',
    viable: viable.map(variant => variant.id),
    text: `${listText(viable.map(variant => variant.label))} preserved the essential contracts and improved the primary measure in the tested scope. Weigh the listed trade-offs against your application's requirements before adopting ${viable.length > 1 ? 'one' : 'it'}.`,
  };
}
