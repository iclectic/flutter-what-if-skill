import { h } from '#ui';

export function mountMeasures(container, ctx) {
  const { experiment, analysis, record } = ctx;
  container.append(h('div', { class: 'section-head' }, h('div', null,
    h('p', { class: 'kicker' }, 'Measurements', h('span', { class: 'dot' }), 'Observed operation counts'),
    h('h2', { id: 'measures-title' }, 'What changed in the work performed'),
    h('p', null, 'These are deterministic counts of instrumented operations in a debug-mode widget test. Build counts describe how much build work was scheduled. Paint counts, when present, come from debugOnProfilePaint. None of them is a profile-mode frame time.'))));
  const wrap = h('div', { class: 'grid-2' });
  container.append(wrap);
  const workloadId = ctx.state.workload ?? analysis.primaryWorkload;
  const measures = analysis.workloads[workloadId]?.measures ?? {};
  for (const definition of experiment.measures ?? []) {
    const values = measures[definition.id] ?? {};
    const present = experiment.variants.filter(variant => values[variant.id]);
    const max = Math.max(1, ...present.map(variant => values[variant.id].value));
    const baseline = values[experiment.baseline]?.value;
    wrap.append(h('figure', { class: 'card card-pad' },
      h('p', { class: 'label' }, definition.primary ? 'Primary measure' : definition.direction === 'none' ? 'Context' : 'Secondary measure'),
      h('h3', { style: { 'font-size': '15.5px', margin: '4px 0 4px' } }, definition.label),
      definition.description ? h('p', { class: 'small muted', style: { 'margin-bottom': '14px' } }, definition.description) : null,
      present.length ? h('div', { class: 'bars', role: 'list' }, present.map(variant => {
        const value = values[variant.id].value;
        return h('div', { class: 'bar-row', role: 'listitem', 'aria-label': `${variant.label}: ${value} ${definition.unit}` },
          h('span', null, variant.label),
          h('span', { class: 'bar-track' },
            h('span', { class: 'bar-fill', style: { width: `${(value / max) * 100}%`, background: ctx.color(variant.id), display: 'block' } }),
            baseline !== undefined ? h('span', { class: 'bar-ref', style: { left: `${(baseline / max) * 100}%` }, title: `Baseline: ${baseline}` }) : null),
          h('span', { class: 'bar-value' }, String(value)));
      })) : h('p', { class: 'muted' }, record.run.status === 'executed' ? 'No values recorded.' : 'Not measured: the experiment was not executed.'),
      h('figcaption', { class: 'small muted depth-internals', style: { 'margin-top': '12px' } },
        `Selection: ${definition.labels ? definition.labels.join(', ') : 'all instrumented widgets'}; ${definition.steps ? `steps ${definition.steps.join(', ')}` : 'all steps'}${definition.causes ? `; causes ${definition.causes.join(', ')}` : ''}. Evidence class: experimentally observed.`)));
  }
  return {};
}
