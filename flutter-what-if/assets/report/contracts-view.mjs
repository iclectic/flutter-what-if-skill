import { h, fill, icon, statusIcon } from '#ui';
import { contractStatuses } from '#contracts';

const kindText = {
  differential: 'Differential: compared with the baseline at every step',
  property: 'Property: must hold for each implementation on its own',
  'no-errors': 'Error check across all steps',
  'lifecycle-balanced': 'Every initState is matched by a dispose',
};

export function statusChip(result, { button = false, on, expanded } = {}) {
  const key = result.intended ? 'intended' : result.status;
  const text = result.intended ? 'Changed (intended)' : contractStatuses[result.status];
  return h(button ? 'button' : 'span', { class: `status ${key}`, on, 'aria-expanded': button ? String(!!expanded) : null }, icon(statusIcon[key]), text);
}

const show = value => value === undefined ? '(absent)' : typeof value === 'string' ? value : JSON.stringify(value, null, 1);

export function mountContracts(container, ctx) {
  const { experiment, analysis } = ctx;
  const st = ctx.state;
  container.append(h('div', { class: 'section-head' }, h('div', null,
    h('p', { class: 'kicker' }, 'Behavioural contracts'),
    h('h2', { id: 'contracts-title' }, 'What must stay the same'),
    h('p', null, 'Contracts are checked against every step of each recorded workload, not just the final screen. Two implementations can end on the same screen while differing in intermediate states, side effects or lifecycle.'))));
  const card = h('div', { class: 'card card-pad' });
  container.append(card);

  function render() {
    const workloadIds = Object.keys(analysis.workloads);
    const multiple = workloadIds.length > 1 && analysis.combined;
    const scope = multiple ? st.contractScope ?? 'all' : analysis.primaryWorkload;
    const results = scope === 'all' ? analysis.combined : analysis.workloads[scope]?.contracts ?? [];
    const workloadOf = result => scope === 'all' ? result.workload : scope;
    const selected = st.contractCell;
    const table = h('table', { class: 'contracts' },
      h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Contract'), experiment.variants.map(variant =>
        h('th', { scope: 'col' }, h('span', { class: 'swatch', style: { background: ctx.color(variant.id), 'margin-right': '6px' } }), variant.label)))),
      h('tbody', null, experiment.contracts.map(contract => {
        const entry = results.find(item => item.id === contract.id);
        return h('tr', null,
          h('th', { scope: 'row' }, contract.title, contract.essential ? h('span', { class: 'essential' }, 'Essential') : null,
            h('span', { class: 'cmeta' }, `${contract.category.replace(/-/g, ' ')} · `, h('span', { class: 'depth-developer' }, kindText[contract.kind])),
            contract.description ? h('span', { class: 'cmeta depth-internals' }, contract.description) : null),
          experiment.variants.map(variant => {
            const result = entry?.results[variant.id] ?? { status: 'not-tested', detail: 'No evaluation recorded.' };
            const key = `${contract.id}/${variant.id}`;
            return h('td', null, statusChip(result, {
              button: true, expanded: selected === key,
              on: { click: () => ctx.set({ contractCell: selected === key ? null : key }) },
            }));
          }));
      })));
    const chooser = multiple ? h('div', { class: 'variant-chips', role: 'group', 'aria-label': 'Workloads to judge', style: { 'margin-bottom': '14px' } },
      [['all', 'All workloads (most severe result)'], ...workloadIds.map(id => [id, ctx.workloadLabel(id)])].map(([id, label]) =>
        h('button', { class: 'vchip', 'aria-pressed': String(scope === id), on: { click: () => ctx.set({ contractScope: id, contractCell: null }) } }, label))) : null;
    const parts = [chooser, h('div', { class: 'matrix-wrap' }, table)];
    if (selected) {
      const [contractId, variantId] = selected.split('/');
      const contract = experiment.contracts.find(c => c.id === contractId);
      const result = results.find(item => item.id === contractId)?.results[variantId];
      if (contract && result) {
        const first = result.mismatches?.[0];
        parts.push(h('div', { class: 'detail-panel', role: 'region', 'aria-label': 'Contract detail' },
          h('h3', null, `${contract.title} — ${ctx.label(variantId)}`),
          h('p', { class: 'small', style: { 'margin-top': '6px' } }, multiple ? `${ctx.workloadLabel(workloadOf(result))}: ` : '', result.detail),
          result.intended ? h('p', { class: 'small muted' }, 'This variant declares the difference as an intended behavioural change, so it is reported but not counted as a regression.') : null,
          first ? h('div', { class: 'compare' },
            h('div', null, h('p', { class: 'label' }, contract.kind === 'differential' ? `Baseline at step ${first.step}` : `Expected at step ${first.step ?? ''}`), h('pre', null, show(first.expected))),
            h('div', null, h('p', { class: 'label' }, `${ctx.label(variantId)} at step ${first.step}`), h('pre', null, show(first.actual)))) : null,
          first && Number.isInteger(first.step) && ctx.record.traces?.[workloadOf(result)] ? h('button', {
            class: 'button', style: { 'margin-top': '12px' },
            on: { click: () => { ctx.set({ workload: workloadOf(result), variant: variantId === experiment.baseline ? st.variant : variantId, layout: 'pair', step: first.step }); ctx.goTo('replay'); } },
          }, `Replay step ${first.step}`) : null));
      }
    }
    parts.push(h('p', { class: 'legend', style: { 'margin-top': '14px' } },
      h('span', null, 'Not applicable: the baseline is the reference for differential contracts.'),
      h('span', null, 'Not tested: the workload never exercised the contract.'),
      h('span', null, 'Inconclusive: evidence was missing or could not be aligned.')));
    fill(card, ...parts);
  }
  render();
  return { update(keys) { if (keys.some(key => ['contractCell', 'contractScope'].includes(key))) render(); } };
}
