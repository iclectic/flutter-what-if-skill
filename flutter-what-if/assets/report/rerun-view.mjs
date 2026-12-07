import { h, icon, copyText, fill } from '#ui';
import { parseIntList, rerunCommand } from '#rerun';

function field(st, key, fallback) {
  if (st[key] !== undefined) return st[key];
  return fallback;
}

/**
 * Inputs that rewrite the recorded re-run command. Charts and outcomes stay
 * those of the captured run; nothing is interpolated.
 */
export function mountRerun(container, ctx, { id = 'rerun-command' } = {}) {
  const bench = ctx.record.artifacts?.benchmark;
  const spec = ctx.experiment.benchmark;
  if (!bench && !spec) return {};
  const measuredSizes = bench
    ? [...new Set(bench.series.flatMap(serie => serie.points.map(point => point.x)))].sort((a, b) => a - b)
    : parseIntList(spec.sizes);
  const measuredLookups = bench
    ? [...new Set(bench.series.map(serie => serie.lookups))].sort((a, b) => a - b)
    : parseIntList(spec.lookups);
  const measuredSamples = bench?.samples ?? spec?.samples ?? 21;
  const st = ctx.state;
  st.rerunSizes ??= measuredSizes.join(', ');
  st.rerunLookups ??= measuredLookups.join(', ');
  st.rerunSamples ??= String(measuredSamples);

  const card = h('div', { class: 'card card-pad rerun-card' });
  container.append(card);

  function render() {
    const sizes = parseIntList(field(st, 'rerunSizes', measuredSizes.join(', ')));
    const lookups = parseIntList(field(st, 'rerunLookups', measuredLookups.join(', ')));
    const samples = Number(field(st, 'rerunSamples', measuredSamples));
    let command = '';
    let error = '';
    try {
      command = rerunCommand({ lab: ctx.experiment.id, sizes, lookups, samples });
    } catch (caught) {
      error = caught.message;
    }
    const extra = sizes.filter(size => !measuredSizes.includes(size));
    const copyButton = h('button', { class: 'icon-button', 'aria-label': 'Copy re-run command', on: { click: () => copyText(command, copyButton) } }, icon('copy'));
    fill(card,
      h('h3', { class: 'label' }, 'Re-run with different sizes'),
      h('p', { class: 'small muted', style: { 'margin-top': '4px' } },
        'This writes a command. The chart, contracts and outcomes above are the recorded run; they do not change here, and unmeasured sizes are not estimated.'),
      h('div', { class: 'rerun-fields' },
        h('label', null, 'Sizes', h('input', {
          id: `${id}-sizes`, class: 'select', type: 'text', value: st.rerunSizes,
          on: { change: event => ctx.set({ rerunSizes: event.target.value }) },
        })),
        h('label', null, 'Lookups per edit', h('input', {
          id: `${id}-lookups`, class: 'select', type: 'text', value: st.rerunLookups,
          on: { change: event => ctx.set({ rerunLookups: event.target.value }) },
        })),
        h('label', null, 'Samples', h('input', {
          id: `${id}-samples`, class: 'select', type: 'number', min: '1', max: '1001', value: st.rerunSamples,
          on: { change: event => ctx.set({ rerunSamples: event.target.value }) },
        }))),
      error ? h('p', { class: 'small', role: 'status', style: { color: 'var(--fail)' } }, error)
        : h('div', { class: 'cmd', style: { 'margin-top': '12px' } }, h('code', { id }, command), copyButton),
      extra.length && !error ? h('p', { class: 'small muted', role: 'status', style: { 'margin-top': '8px' } },
        `${extra.map(String).join(', ')} ${extra.length === 1 ? 'was' : 'were'} not measured in this record. The command would measure ${extra.length === 1 ? 'it' : 'them'}; nothing is interpolated.`) : null);
  }

  render();
  return { update(keys) { if (keys.some(key => key.startsWith('rerun'))) render(); } };
}
