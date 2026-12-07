// Trace queries shared by contracts, measures, alignment and the report.

export const stepEvents = (step, type) => step.events.filter(event => !type || event.type === type);

export const canonical = value => JSON.stringify(value, (key, item) =>
  item && typeof item === 'object' && !Array.isArray(item)
    ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b)))
    : item);

export const sameValue = (a, b) => canonical(a) === canonical(b);

/**
 * Read a dotted observation path such as `state.pagesRead`, or
 * `effects:<name>` for only the effects recorded under that name.
 */
export function observation(step, key) {
  if (key.startsWith('effects:')) {
    const name = key.slice(8);
    const effects = step.observations?.effects;
    return Array.isArray(effects) ? effects.filter(effect => effect === name || effect.startsWith(`${name} `)) : undefined;
  }
  let value = step.observations;
  for (const part of key.split('.')) {
    if (value === null || typeof value !== 'object' || !Object.hasOwn(value, part)) return undefined;
    value = value[part];
  }
  return value;
}

/** Pair the steps of two traces by position and verify the interactions match. */
export function alignSteps(reference, candidate) {
  const length = Math.max(reference.steps.length, candidate.steps.length);
  const pairs = [];
  for (let index = 0; index < length; index++) {
    const a = reference.steps[index];
    const b = candidate.steps[index];
    pairs.push({ index, id: a?.id ?? b?.id, reference: a, candidate: b, aligned: !!a && !!b && a.id === b.id });
  }
  return { pairs, complete: pairs.every(pair => pair.aligned) };
}

/** Count build, paint or lifecycle events selected by a measure definition. */
export function measure(definition, trace) {
  const perStep = [];
  const byLabel = {};
  const byCause = {};
  let value = 0;
  for (const step of trace.steps) {
    let count = 0;
    const included = !definition.steps || definition.steps.includes(step.id);
    const kind = definition.event && definition.event !== 'build' ? (definition.event === 'paint' ? 'paint' : 'lifecycle') : 'build';
    for (const event of stepEvents(step, kind)) {
      if (!included) continue;
      if (kind === 'lifecycle' && event.event !== definition.event) continue;
      if (definition.labels && !definition.labels.includes(event.label)) continue;
      if (definition.causes && !definition.causes.includes(event.cause)) continue;
      count++;
      byLabel[event.label] = (byLabel[event.label] ?? 0) + 1;
      if (event.cause) byCause[event.cause] = (byCause[event.cause] ?? 0) + 1;
    }
    perStep.push(count);
    value += count;
  }
  return { value, perStep, byLabel, byCause };
}

/** Multiset difference of build signatures (label and cause) between two steps. */
export function buildDelta(reference, candidate) {
  const signature = event => `${event.label} · ${event.cause}`;
  const counts = new Map();
  for (const event of stepEvents(reference, 'build')) counts.set(signature(event), (counts.get(signature(event)) ?? 0) + 1);
  for (const event of stepEvents(candidate, 'build')) counts.set(signature(event), (counts.get(signature(event)) ?? 0) - 1);
  const removed = [];
  const added = [];
  for (const [key, count] of counts) {
    for (let i = 0; i < Math.abs(count); i++) (count > 0 ? removed : added).push(key);
  }
  return { removed, added };
}

/**
 * The earliest aligned step at which observable behaviour differs, and
 * separately the earliest step at which instrumented internal work differs.
 */
export function earliestDivergence(reference, candidate, keys) {
  const { pairs, complete } = alignSteps(reference, candidate);
  let observable = null;
  let internal = null;
  for (const pair of pairs) {
    if (!pair.aligned) return { observable, internal, alignment: 'broken', at: pair.index };
    if (!observable) {
      for (const key of keys) {
        const expected = observation(pair.reference, key);
        const actual = observation(pair.candidate, key);
        if (expected === undefined && actual === undefined) continue;
        if (!sameValue(expected, actual)) {
          observable = { step: pair.index, stepId: pair.id, key, expected, actual };
          break;
        }
      }
    }
    if (!internal) {
      const delta = buildDelta(pair.reference, pair.candidate);
      if (delta.removed.length || delta.added.length) internal = { step: pair.index, stepId: pair.id, ...delta };
    }
    if (observable && internal) break;
  }
  return { observable, internal, alignment: complete ? 'complete' : 'partial' };
}
