export const outcomeLabels = {
  reference: 'Reference implementation',
  'verified-improvement': 'Verified improvement within the tested scope',
  'behavioural-regression': 'Behavioural regression detected',
  'performance-regression': 'Regression in the measured scope',
  'no-meaningful-improvement': 'No meaningful improvement observed',
  'improvement-with-tradeoffs': 'Improvement with additional trade-offs',
  'partial-improvement': 'Partial improvement: some baseline failures remain',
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
  const resultOf = (contract, id = variant.id) => contracts.find(entry => entry.id === contract.id)?.results[id];
  const baselineFailed = contract => resultOf(contract, experiment.baseline)?.status === 'failed';
  const failed = essential.filter(contract => resultOf(contract)?.status === 'failed' && !resultOf(contract).intended);
  const regressions = failed.filter(contract => !baselineFailed(contract));
  const shared = failed.filter(baselineFailed);
  const fixes = essential.filter(contract => baselineFailed(contract) && resultOf(contract)?.status === 'passed');
  const unknown = essential.filter(contract => ['inconclusive', 'not-tested'].includes(resultOf(contract)?.status));
  const intended = experiment.contracts.filter(contract => resultOf(contract)?.intended);
  for (const contract of intended) reasons.push(`Intended behavioural change: “${contract.title}” differs from the baseline by design.`);
  if (regressions.length) {
    const where = result => result.workload && result.workload !== experiment.workloads[0]?.id ? ` (workload “${result.workload}”)` : '';
    for (const contract of regressions) reasons.push(`Essential contract failed${where(resultOf(contract))}: “${contract.title}”. ${resultOf(contract).detail}`);
    if (comparison && comparison.value !== comparison.baseline) {
      reasons.push(`${comparison.label} also changed from ${comparison.baseline} to ${comparison.value}. A change in the measure does not offset a broken essential contract.`);
    }
    return { class: 'behavioural-regression', reasons };
  }
  if (unknown.length) {
    for (const contract of unknown) reasons.push(`Essential contract “${contract.title}” is ${resultOf(contract).status.replace('-', ' ')}.`);
    return { class: 'equivalence-not-established', reasons };
  }
  for (const contract of fixes) reasons.push(`Fixes a baseline failure: “${contract.title}” fails for the baseline and passes here.`);
  for (const contract of shared) reasons.push(`Still fails, as the baseline does: “${contract.title}”.`);
  if (fixes.length && shared.length) {
    reasons.push('No essential contract that the baseline passes was broken, but the variant does not fix every baseline failure.');
    return { class: 'partial-improvement', reasons };
  }
  reasons.push(shared.length
    ? 'No essential contract that the baseline passes was broken. A finite workload cannot prove equivalence for all inputs.'
    : 'Every essential contract passed for the tested workload. A finite workload cannot prove equivalence for all inputs.');
  if (!comparison) {
    if (fixes.length) {
      reasons.push('No primary measurement was available; the improvement is behavioural.');
      for (const cost of variant.costs ?? []) reasons.push(`Trade-off: ${cost}`);
      return { class: variant.costs?.length ? 'improvement-with-tradeoffs' : 'verified-improvement', reasons };
    }
    return { class: 'inconclusive', reasons: [...reasons, 'No primary measure was declared, so behaviour matched but no benefit is claimed.'] };
  }
  const delta = comparison.value - comparison.baseline;
  const better = comparison.direction === 'higher' ? delta > 0 : delta < 0;
  const worse = comparison.direction === 'higher' ? delta < 0 : delta > 0;
  if (comparison.significant === false) {
    reasons.push(`The difference in ${comparison.label.toLowerCase()} is within measurement variability.`);
    return { class: 'no-meaningful-improvement', reasons };
  }
  if (worse) {
    reasons.push(`${comparison.label} rose from ${comparison.baseline} to ${comparison.value}.`);
    if (fixes.length) return { class: 'improvement-with-tradeoffs', reasons: [...reasons, 'Trade-off: the behavioural fix costs more of the primary measure.'] };
    return { class: 'performance-regression', reasons };
  }
  if (!better) {
    reasons.push(`${comparison.label} is unchanged (${comparison.value}).`);
    if (fixes.length) {
      const costs = variant.costs ?? [];
      for (const cost of costs) reasons.push(`Trade-off: ${cost}`);
      return { class: costs.length ? 'improvement-with-tradeoffs' : 'verified-improvement', reasons };
    }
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
    const matched = experiment.variants.filter(variant => outcomes[variant.id]?.class === 'inconclusive');
    if (matched.length) {
      return {
        class: 'inconclusive',
        viable: [],
        text: `${listText(matched.map(variant => variant.label))} matched the original in every executed workload, but no measure of benefit was declared, so this experiment does not show that adopting ${matched.length > 1 ? 'one' : 'it'} is worthwhile. The other alternatives broke an essential contract or brought no improvement.`,
      };
    }
    const executed = Object.values(outcomes).some(outcome => outcome.class !== 'insufficient-environment' && outcome.class !== 'reference');
    return executed
      ? { class: 'original-preferable', viable: [], text: 'No alternative both preserved the essential contracts and improved the primary measure, so the original implementation remains preferable under the tested conditions.' }
      : { class: 'insufficient-environment', viable: [], text: 'No alternative was executed. Run the experiment where Flutter is available before drawing a conclusion.' };
  }
  const fixing = viable.filter(variant => outcomes[variant.id].reasons.some(reason => reason.startsWith('Fixes a baseline failure')));
  const pronoun = viable.length > 1 ? 'one' : 'it';
  const tradeoffs = viable.some(variant => outcomes[variant.id].class === 'improvement-with-tradeoffs');
  const advice = tradeoffs
    ? `Weigh the listed trade-offs against your application's requirements before adopting ${pronoun}.`
    : `No trade-offs were recorded, but the result holds only for the tested workloads; review the evidence before adopting ${pronoun}.`;
  const text = fixing.length === viable.length
    ? `The original implementation fails essential contracts that ${listText(viable.map(variant => variant.label))} ${viable.length > 1 ? 'pass' : 'passes'}, without breaking any contract the original passes. ${advice}`
    : `${listText(viable.map(variant => variant.label))} preserved the essential contracts and improved the primary measure in the tested scope. ${advice}`;
  return { class: 'alternatives-viable', viable: viable.map(variant => variant.id), text };
}
