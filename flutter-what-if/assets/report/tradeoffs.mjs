import { h, fill } from '#ui';
import { paretoFront, weightedOrder } from '#pareto';

export function tradeoffValues(ctx) {
  const { experiment, analysis } = ctx;
  const workload = analysis.workloads[analysis.primaryWorkload];
  const rows = experiment.tradeoffs.map(dimension => {
    const cells = {};
    for (const variant of experiment.variants) {
      if (dimension.basis === 'contracts') {
        const results = (dimension.contracts ?? []).map(id => workload?.contracts.find(c => c.id === id)?.results[variant.id]).filter(Boolean);
        const failed = results.filter(r => r.status === 'failed' && !r.intended).length;
        const unknown = results.filter(r => ['not-tested', 'inconclusive'].includes(r.status)).length;
        cells[variant.id] = unknown && !failed
          ? { value: NaN, text: `${unknown} not established` }
          : { value: failed, text: failed ? `${failed} of ${results.length} failed` : 'All passed', tone: failed ? 'failed' : 'passed' };
      } else if (dimension.basis === 'measure') {
        const value = workload?.measures[dimension.measure]?.[variant.id]?.value;
        const unit = experiment.measures.find(m => m.id === dimension.measure)?.unit ?? '';
        cells[variant.id] = Number.isFinite(value) ? { value, text: `${value} ${unit}` } : { value: NaN, text: 'Not measured' };
      } else {
        const assessment = dimension.assessments?.[variant.id];
        cells[variant.id] = assessment ? { value: assessment.rank, text: assessment.note, rank: assessment.rank } : { value: NaN, text: 'Not assessed' };
      }
    }
    return { dimension, cells };
  });
  return rows;
}

export function mountTradeoffs(container, ctx) {
  const { experiment } = ctx;
  const st = ctx.state;
  st.included ??= Object.fromEntries(experiment.tradeoffs.map(d => [d.id, true]));
  st.weights ??= Object.fromEntries(experiment.tradeoffs.map(d => [d.id, d.basis === 'contracts' ? 3 : 1]));
  container.append(h('div', { class: 'section-head' }, h('div', null,
    h('p', { class: 'kicker' }, 'Trade-offs'),
    h('h2', { id: 'tradeoffs-title' }, 'No single score'),
    h('p', null, 'Each dimension is kept separate. Measured and contract-based rows come from this run. Assessment rows are engineering judgements, ranked 0 (least cost) to 4, and are labelled as such.'))));
  const card = h('div', { class: 'card card-pad' });
  container.append(card);
  const rows = tradeoffValues(ctx);

  function render() {
    const dims = experiment.tradeoffs.filter(d => st.included[d.id]).map(d => d.id);
    const table = experiment.variants.map(variant => ({ id: variant.id, values: Object.fromEntries(rows.map(row => [row.dimension.id, row.cells[variant.id].value])) }));
    const front = new Set(paretoFront(table, dims));
    const order = weightedOrder(table, Object.fromEntries(dims.map(d => [d, Number(st.weights[d])])));
    const grid = h('table', { class: 'tradeoff' },
      h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Dimension'), experiment.variants.map(variant => h('th', { scope: 'col' },
        h('span', { class: 'swatch', style: { background: ctx.color(variant.id), 'margin-right': '6px' } }), variant.label,
        front.has(variant.id) ? h('span', { class: 'pareto', title: 'Pareto-efficient on the selected dimensions' }, ' ◆') : null)))),
      h('tbody', null, rows.map(({ dimension, cells }) => h('tr', { style: { opacity: st.included[dimension.id] ? '1' : '.45' } },
        h('th', { scope: 'row' }, dimension.label,
          h('span', { class: `basis ${dimension.basis === 'assessment' ? 'assessment' : 'measured'}` }, dimension.basis === 'assessment' ? 'Assessment' : dimension.basis === 'measure' ? 'Measured' : 'Contracts')),
        experiment.variants.map(variant => {
          const cell = cells[variant.id];
          return h('td', null,
            cell.rank !== undefined ? h('span', { class: 'rank', role: 'img', 'aria-label': `rank ${cell.rank} of 4` }, [0, 1, 2, 3].map(i => h('i', { class: i < cell.rank ? 'on' : null }))) : null,
            cell.tone ? h('span', { class: `status ${cell.tone}` }, cell.text) : h('span', { class: cell.rank !== undefined ? 'small' : null }, cell.text));
        })))));
    const controls = h('div', { class: 'weights' },
      h('p', { class: 'label' }, 'Your priorities'),
      rows.map(({ dimension }) => h('div', { class: 'weight' },
        h('input', { type: 'checkbox', id: `inc-${dimension.id}`, checked: st.included[dimension.id] ? true : null, 'aria-label': `Include ${dimension.label} in the comparison`, on: { change: event => ctx.set({ included: { ...st.included, [dimension.id]: event.target.checked } }) } }),
        h('label', { for: `inc-${dimension.id}` }, dimension.label),
        h('input', { type: 'range', min: '0', max: '3', step: '1', value: String(st.weights[dimension.id]), 'aria-label': `Weight for ${dimension.label}`, disabled: st.included[dimension.id] ? null : true, on: { change: event => ctx.set({ weights: { ...st.weights, [dimension.id]: Number(event.target.value) } }) } }),
        h('span', { class: 'mono small', 'aria-hidden': 'true' }, String(st.weights[dimension.id])))));
    fill(card,
      h('div', { class: 'matrix-wrap' }, grid),
      h('div', { class: 'grid-2', style: { 'margin-top': '20px' } },
        controls,
        h('div', null,
          h('p', { class: 'label' }, 'Pareto-efficient on selected dimensions'),
          h('p', { style: { margin: '6px 0 12px' } }, front.size ? [...front].map(ctx.label).join(', ') : 'None comparable: a selected dimension has missing values.'),
          h('p', { class: 'small muted' }, '◆ No other variant is at least as good on every selected dimension and strictly better on one. Unmeasured dimensions exclude a variant rather than being guessed.'),
          h('p', { class: 'label', style: { 'margin-top': '14px' } }, 'Reading order with your weights'),
          h('ol', { class: 'bullets', style: { 'margin-top': '6px' } }, order.map(id => h('li', null, ctx.label(id)))),
          h('p', { class: 'small muted', style: { 'margin-top': '8px' } }, 'The order is a reading aid for your priorities, not a quality score. It does not change the recorded outcome.'))));
  }
  render();
  return { update(keys) { if (keys.some(key => ['included', 'weights'].includes(key))) render(); } };
}
