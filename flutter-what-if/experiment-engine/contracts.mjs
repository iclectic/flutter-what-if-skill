import { alignSteps, observation, sameValue, stepEvents } from './traces.mjs';

export const contractStatuses = {
  passed: 'Passed',
  failed: 'Failed',
  'not-applicable': 'Not applicable',
  'not-tested': 'Not tested',
  inconclusive: 'Inconclusive',
};

const included = (contract, step) => step.id !== 'unmount' && (!contract.steps || contract.steps.includes(step.id));

function differential(contract, trace, reference) {
  if (!reference) return { status: 'inconclusive', detail: 'The baseline trace is missing, so no comparison was possible.' };
  const { pairs, complete } = alignSteps(reference, trace);
  if (!complete) return { status: 'inconclusive', detail: 'The workloads did not produce aligned interaction sequences.' };
  const mismatches = [];
  let compared = 0;
  for (const pair of pairs) {
    if (!included(contract, pair.reference)) continue;
    const expected = observation(pair.reference, contract.observation);
    const actual = observation(pair.candidate, contract.observation);
    if (expected === undefined && actual === undefined) continue;
    compared++;
    if (!sameValue(expected, actual)) mismatches.push({ step: pair.index, stepId: pair.id, expected, actual });
  }
  if (!compared) return { status: 'not-tested', detail: 'The workload never produced this observation.' };
  if (!mismatches.length) return { status: 'passed', detail: `Matched the baseline at ${compared} of ${compared} compared steps.`, compared };
  return {
    status: 'failed',
    detail: `Differed from the baseline at ${mismatches.length} of ${compared} compared steps; first at step ${mismatches[0].step}.`,
    compared,
    mismatches,
  };
}

function property(contract, trace) {
  const violations = [];
  let compared = 0;
  for (const step of trace.steps) {
    if (!included(contract, step)) continue;
    const value = observation(step, contract.observation);
    if (value === undefined || value === null) continue;
    compared++;
    if (!sameValue(value, contract.expect)) violations.push({ step: step.index, stepId: step.id, expected: contract.expect, actual: value });
  }
  if (!compared) return { status: 'not-tested', detail: 'No step exercised this property.' };
  if (!violations.length) return { status: 'passed', detail: `Held at all ${compared} steps where it applied.`, compared };
  return {
    status: 'failed',
    detail: `Violated at ${violations.length} of ${compared} applicable steps; first at step ${violations[0].step}.`,
    compared,
    mismatches: violations,
  };
}

function noErrors(trace) {
  const errors = trace.steps.flatMap(step => (step.observations.errors ?? []).map(message => ({ step: step.index, stepId: step.id, actual: message })));
  return errors.length
    ? { status: 'failed', detail: `${errors.length} framework error(s) recorded; first at step ${errors[0].step}.`, mismatches: errors }
    : { status: 'passed', detail: `No framework errors in ${trace.steps.length} steps.` };
}

function lifecycleBalanced(trace) {
  if (!trace.steps.some(step => step.id === 'unmount')) return { status: 'not-tested', detail: 'The workload did not unmount the screen.' };
  const open = new Map();
  for (const step of trace.steps) {
    for (const event of stepEvents(step, 'lifecycle')) {
      if (event.event === 'initState') open.set(event.state, { label: event.label, step: step.index });
      if (event.event === 'dispose') open.delete(event.state);
    }
  }
  if (!open.size) return { status: 'passed', detail: 'Every instrumented State that was initialised was disposed.' };
  const leaks = [...open.entries()].map(([state, info]) => ({ step: info.step, actual: `${info.label} State #${state} was never disposed` }));
  return { status: 'failed', detail: `${leaks.length} instrumented State object(s) were not disposed.`, mismatches: leaks };
}

export function evaluateContract(contract, variant, trace, reference, baselineId) {
  if (contract.appliesTo && !contract.appliesTo.includes(variant.id)) {
    return { status: 'not-applicable', detail: 'The contract does not apply to this variant.' };
  }
  if (!trace) return { status: 'inconclusive', detail: 'No trace was recorded for this variant.' };
  if (contract.kind === 'differential' && variant.id === baselineId) {
    return { status: 'not-applicable', detail: 'The baseline is the reference for differential contracts.' };
  }
  const result = contract.kind === 'differential' ? differential(contract, trace, reference)
    : contract.kind === 'property' ? property(contract, trace)
    : contract.kind === 'no-errors' ? noErrors(trace)
    : lifecycleBalanced(trace);
  const intended = result.status === 'failed' && (variant.intendedChanges ?? []).includes(contract.id);
  return intended ? { ...result, intended: true } : result;
}

/** Evaluate every contract for every variant against one workload. */
export function evaluateContracts(experiment, traces) {
  const reference = traces[experiment.baseline];
  if (!Object.keys(traces).length) {
    const notRun = { status: 'not-tested', detail: 'This workload was not executed, so the contract was not checked.' };
    return experiment.contracts.map(contract => ({
      id: contract.id,
      results: Object.fromEntries(experiment.variants.map(variant => [variant.id,
        contract.appliesTo && !contract.appliesTo.includes(variant.id)
          ? { status: 'not-applicable', detail: 'The contract does not apply to this variant.' }
          : notRun])),
    }));
  }
  return experiment.contracts.map(contract => ({
    id: contract.id,
    results: Object.fromEntries(experiment.variants.map(variant => [
      variant.id,
      evaluateContract(contract, variant, traces[variant.id], reference, experiment.baseline),
    ])),
  }));
}
