import { h, highlightDart } from '#ui';

const valueText = value => {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && value.label) return value.label;
  return JSON.stringify(value);
};

export function mountPropertySearch(container, ctx) {
  const { record, experiment } = ctx;
  const search = record.artifacts['property-search'] ?? record.artifacts.propertySearch;
  if (!search) return {};
  const minimal = search.minimal?.value ?? search.minimal?.sequence?.[0];
  container.append(h('div', { class: 'section-head' }, h('div', null,
    h('p', { class: 'kicker' }, 'Typed property search', h('span', { class: 'dot' }), `seed ${search.seed}`),
    h('h2', { id: 'property-search-title' }, search.found ? 'A generated input that exposes the difference' : 'No counterexample found within the budget'),
    h('p', null, search.found
      ? `The generator drew ${search.explored} values against ${ctx.label(search.variant)} and the rounded oracle, stopped at the first failure, then shrunk the value while keeping that failure.`
      : `${search.explored} values were tried without finding a divergence. That bounds the search; it does not prove equivalence.`))));

  const stats = h('div', { class: 'stats-row' },
    h('div', { class: 'stat' }, h('b', null, String(search.explored)), h('span', null, `of ${search.budget} values explored`)),
    search.found ? h('div', { class: 'stat' }, h('b', null, valueText(search.original)), h('span', null, 'first failing input')) : null,
    search.found ? h('div', { class: 'stat' }, h('b', null, valueText(minimal)), h('span', null, search.minimal.oneMinimal ? 'after shrinking (1-minimal)' : 'after shrinking (budget reached)')) : null,
    search.found ? h('div', { class: 'stat' }, h('b', null, String(search.minimal.tests)), h('span', null, 'checks while shrinking')) : null);
  const parts = [stats];
  if (search.found) {
    parts.push(
      h('p', { class: 'label', style: { 'margin-top': '22px' } }, 'First failing value → shrunk'),
      h('div', { class: 'seq', style: { 'margin-top': '8px' } },
        h('span', { class: 'op dropped' }, valueText(search.original)),
        h('span', { class: 'small muted' }, '→'),
        h('span', { class: 'op kept' }, valueText(minimal))),
      h('p', { class: 'small', style: { 'margin-top': '14px' } }, h('b', null, 'Violated contract: '), experiment.contracts.find(c => c.id === search.contract)?.title ?? search.contract, '.', search.failure && search.failure !== search.contract ? ` ${search.failure}` : ''),
      h('p', { class: 'small muted' }, search.minimal.oneMinimal
        ? 'No single-field shrink still fails. Smaller failing values may exist; this is the smallest one found, not a proven global minimum.'
        : 'Shrinking stopped at its execution budget, so the value may still contain redundant magnitude.'),
      record.traces?.counterexample ? h('button', { class: 'button', style: { 'margin-top': '10px' }, on: { click: () => { ctx.set({ workload: 'counterexample', variant: search.variant, layout: 'pair', step: 0 }); ctx.goTo('replay'); } } }, 'Replay the shrunk input') : null);
  }
  if (search.generator) parts.push(h('p', { class: 'small muted depth-developer', style: { 'margin-top': '12px' } }, `Generator: ${search.generator}`));
  if (search.property) parts.push(h('p', { class: 'small muted depth-developer' }, `Property: ${search.property}`));
  container.append(h('div', { class: 'card card-pad' }, parts));

  const regression = Object.entries(record.artifacts).find(([name]) => name.startsWith('regression--'))?.[1];
  if (regression?.source) {
    container.append(h('div', { class: 'card', style: { 'margin-top': '16px' } },
      h('div', { class: 'card-pad' },
        h('p', { class: 'label' }, 'Generated regression test'),
        h('p', { class: 'small', style: { 'margin-top': '6px' } }, 'The engine wrote this test from the shrunk value.')),
      h('pre', { class: 'code', role: 'region', tabindex: '0', 'aria-label': 'Generated regression test' }, regression.source.replace(/\n$/, '').split('\n').map((line, index) =>
        h('div', { class: 'ln' }, h('span', { class: 'no' }, String(index + 1)), h('span', { class: 'sign' }), h('span', { class: 'tx' }, highlightDart(line)))))));
  }
  return {};
}
