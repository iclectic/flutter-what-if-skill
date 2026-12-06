// A deliberately small JSON Schema (2020-12 subset) validator so the engine
// needs no package installation. Supported keywords: type, const, enum,
// required, properties, additionalProperties, items, minItems, minLength,
// maxLength, pattern, minimum, maximum, $ref (local $defs only), anyOf.

const typeOf = value => Array.isArray(value) ? 'array'
  : value === null ? 'null'
  : Number.isInteger(value) ? 'integer'
  : typeof value;

const matchesType = (value, type) => {
  const actual = typeOf(value);
  return actual === type || (type === 'number' && actual === 'integer');
};

const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function validateSchema(schema, value, root = schema, path = '$', errors = []) {
  if (schema.$ref) {
    const name = schema.$ref.replace(/^#\/\$defs\//, '');
    const target = root.$defs?.[name];
    if (!target) throw new Error(`Unresolvable schema reference ${schema.$ref}`);
    return validateSchema(target, value, root, path, errors);
  }
  if (schema.anyOf) {
    const ok = schema.anyOf.some(option => validateSchema(option, value, root, path, []).length === 0);
    if (!ok) errors.push(`${path} does not match any allowed form`);
    return errors;
  }
  if ('const' in schema && !equal(schema.const, value)) errors.push(`${path} must equal ${JSON.stringify(schema.const)}`);
  if (schema.enum && !schema.enum.some(option => equal(option, value))) {
    errors.push(`${path} must be one of ${schema.enum.join(', ')}`);
  }
  if (schema.type) {
    const types = [].concat(schema.type);
    if (!types.some(type => matchesType(value, type))) {
      errors.push(`${path} must be ${types.join(' or ')}`);
      return errors;
    }
  }
  if (typeof value === 'string') {
    if (schema.minLength !== undefined && value.length < schema.minLength) errors.push(`${path} is too short`);
    if (schema.maxLength !== undefined && value.length > schema.maxLength) errors.push(`${path} is too long`);
    if (schema.pattern && !new RegExp(schema.pattern, 'u').test(value)) errors.push(`${path} has an invalid format`);
  }
  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) errors.push(`${path} must be ≥ ${schema.minimum}`);
    if (schema.maximum !== undefined && value > schema.maximum) errors.push(`${path} must be ≤ ${schema.maximum}`);
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) errors.push(`${path} needs at least ${schema.minItems} items`);
    if (schema.items) value.forEach((item, index) => validateSchema(schema.items, item, root, `${path}[${index}]`, errors));
  }
  if (typeOf(value) === 'object') {
    for (const key of schema.required ?? []) {
      if (!Object.hasOwn(value, key)) errors.push(`${path}.${key} is required`);
    }
    for (const [key, item] of Object.entries(value)) {
      const property = schema.properties?.[key];
      if (property) validateSchema(property, item, root, `${path}.${key}`, errors);
      else if (schema.additionalProperties === false) errors.push(`${path}.${key} is not allowed`);
      else if (typeof schema.additionalProperties === 'object') {
        validateSchema(schema.additionalProperties, item, root, `${path}.${key}`, errors);
      }
    }
  }
  return errors;
}

const unique = (items, label, errors) => {
  const seen = new Set();
  for (const item of items) {
    if (seen.has(item)) errors.push(`Duplicate ${label} "${item}"`);
    seen.add(item);
  }
  return seen;
};

/** Cross-reference checks that a JSON Schema cannot express. */
export function validateExperimentReferences(experiment) {
  const errors = [];
  const variants = unique(experiment.variants.map(v => v.id), 'variant', errors);
  const contracts = unique(experiment.contracts.map(c => c.id), 'contract', errors);
  const measures = unique((experiment.measures ?? []).map(m => m.id), 'measure', errors);
  unique(experiment.workloads.map(w => w.id), 'workload', errors);
  if (!variants.has(experiment.baseline)) errors.push(`Baseline "${experiment.baseline}" is not a variant`);
  for (const variant of experiment.variants) {
    for (const id of variant.intendedChanges ?? []) {
      if (!contracts.has(id)) errors.push(`Variant ${variant.id} names unknown contract "${id}"`);
    }
  }
  for (const contract of experiment.contracts) {
    if (['differential', 'property'].includes(contract.kind) && !contract.observation) {
      errors.push(`Contract ${contract.id} needs an observation`);
    }
    if (contract.kind === 'property' && !('expect' in contract)) errors.push(`Contract ${contract.id} needs an expected value`);
    for (const id of contract.appliesTo ?? []) if (!variants.has(id)) errors.push(`Contract ${contract.id} names unknown variant "${id}"`);
  }
  if ((experiment.measures ?? []).filter(m => m.primary).length > 1) errors.push('Only one measure can be primary');
  if (experiment.graph) {
    const nodes = unique(experiment.graph.nodes.map(n => n.id), 'graph node', errors);
    for (const edge of experiment.graph.edges) {
      if (!nodes.has(edge.from) || !nodes.has(edge.to)) errors.push(`Graph edge ${edge.from} → ${edge.to} names an unknown node`);
      if (edge.measure && !measures.has(edge.measure)) errors.push(`Graph edge names unknown measure "${edge.measure}"`);
      if (['hypothetical', 'unresolved'].includes(edge.evidence) && !edge.needed) {
        errors.push(`Graph edge ${edge.from} → ${edge.to} must state the evidence needed to resolve it`);
      }
      for (const id of edge.variants ?? []) if (!variants.has(id)) errors.push(`Graph edge names unknown variant "${id}"`);
    }
  }
  for (const tradeoff of experiment.tradeoffs ?? []) {
    if (tradeoff.basis === 'measure' && !measures.has(tradeoff.measure)) errors.push(`Trade-off ${tradeoff.id} names unknown measure`);
    if (tradeoff.basis === 'assessment') {
      for (const id of Object.keys(tradeoff.assessments ?? {})) if (!variants.has(id)) errors.push(`Trade-off ${tradeoff.id} names unknown variant "${id}"`);
    }
    for (const id of tradeoff.contracts ?? []) if (!contracts.has(id)) errors.push(`Trade-off ${tradeoff.id} names unknown contract "${id}"`);
  }
  if (experiment.counterexample) {
    if (!variants.has(experiment.counterexample.variant)) errors.push('Counterexample search names an unknown variant');
    if (!contracts.has(experiment.counterexample.contract)) errors.push('Counterexample search names an unknown contract');
  }
  if (experiment.benchmark) {
    const { reference, candidate, sizes, lookups, operatingPoint } = experiment.benchmark;
    if (!variants.has(reference) || !variants.has(candidate)) errors.push('Benchmark names an unknown variant');
    if (reference === candidate) errors.push('Benchmark reference and candidate must differ');
    if (!sizes.includes(operatingPoint.n) || !lookups.includes(operatingPoint.lookups)) errors.push('Benchmark operating point must be one of the measured sizes and lookup counts');
    if (sizes.some((size, index) => index && size <= sizes[index - 1])) errors.push('Benchmark sizes must be strictly increasing');
  }
  return errors;
}
