import { h, fill, s } from '#ui';
import { mountRerun } from '#rerun-view';

const W = 720;
const H = 330;
const M = { l: 58, r: 20, t: 18, b: 44 };

const logScale = (domain, range) => value => range[0] + (Math.log(value) - Math.log(domain[0])) / (Math.log(domain[1]) - Math.log(domain[0])) * (range[1] - range[0]);

function ratioChart(series, colors, operating) {
  const xs = series.flatMap(serie => serie.points.map(p => p.x));
  const ys = series.flatMap(serie => serie.points.flatMap(p => [p.ci.low, p.ci.high]));
  const xDomain = [Math.min(...xs), Math.max(...xs)];
  const yDomain = [Math.min(0.5, ...ys) * 0.9, Math.max(2, ...ys) * 1.1];
  const x = logScale(xDomain, [M.l, W - M.r]);
  const y = logScale(yDomain, [H - M.b, M.t]);
  const yTicks = [0.125, 0.25, 0.5, 1, 2, 4, 8, 16].filter(v => v >= yDomain[0] && v <= yDomain[1]);
  const xTicks = [...new Set(xs)].sort((a, b) => a - b);
  return s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Ratio of alternative to baseline time by collection size, with 95% bootstrap intervals' },
    s('g', { class: 'grid' }, yTicks.map(v => s('line', { x1: M.l, x2: W - M.r, y1: y(v), y2: y(v) }))),
    s('line', { x1: M.l, x2: W - M.r, y1: y(1), y2: y(1), stroke: 'var(--ink-2)', 'stroke-width': '1.4', 'stroke-dasharray': '5 4' }),
    operating && operating.n >= xDomain[0] && operating.n <= xDomain[1] ? s('g', null,
      s('line', { x1: x(operating.n), x2: x(operating.n), y1: M.t, y2: H - M.b, stroke: 'var(--accent)', 'stroke-width': '1.2', 'stroke-dasharray': '2 4' }),
      s('text', { x: x(operating.n) + 6, y: M.t + 26, fill: 'var(--accent)', style: { font: '600 11px var(--sans)' } }, `operating point · ${operating.lookups} per edit`)) : null,
    s('text', { x: W - M.r - 4, y: y(1) - 6, 'text-anchor': 'end', fill: 'var(--ink-2)', style: { font: '600 11px var(--mono)' } }, 'parity'),
    s('text', { x: M.l + 6, y: M.t + 12, fill: 'var(--muted)', style: { font: '11px var(--sans)' } }, '↑ alternative slower'),
    s('text', { x: M.l + 6, y: H - M.b - 8, fill: 'var(--muted)', style: { font: '11px var(--sans)' } }, '↓ alternative faster'),
    s('g', { class: 'axis' },
      yTicks.map(v => s('text', { x: M.l - 8, y: y(v) + 4, 'text-anchor': 'end' }, `${v}×`)),
      xTicks.map(v => s('text', { x: x(v), y: H - M.b + 18, 'text-anchor': 'middle' }, String(v))),
      s('text', { x: (M.l + W - M.r) / 2, y: H - 6, 'text-anchor': 'middle' }, 'collection size (log scale)')),
    series.map((serie, index) => {
      const color = colors[index % colors.length];
      const band = serie.points.map(p => `${x(p.x)},${y(p.ci.high)}`).concat([...serie.points].reverse().map(p => `${x(p.x)},${y(p.ci.low)}`)).join(' ');
      const line = serie.points.map((p, i) => `${i ? 'L' : 'M'} ${x(p.x)} ${y(p.ci.ratio)}`).join(' ');
      return s('g', { class: 'series' },
        s('polygon', { class: 'band', points: band, fill: color }),
        s('path', { d: line, stroke: color }),
        serie.points.map(p => s('circle', { cx: x(p.x), cy: y(p.ci.ratio), r: '3.6', fill: color }, s('title', null, `${serie.label}, n=${p.x}: ratio ${p.ci.ratio.toFixed(2)} (95% CI ${p.ci.low.toFixed(2)}–${p.ci.high.toFixed(2)})`))));
    }));
}

export function mountBreakEven(container, ctx) {
  const bench = ctx.record.artifacts.benchmark;
  const st = ctx.state;
  st.series ??= bench.series.map(serie => serie.id);
  container.append(h('div', { class: 'section-head' }, h('div', null,
    h('p', { class: 'kicker' }, 'Break-even explorer', h('span', { class: 'dot' }), bench.kind === 'measured' ? 'Benchmark measured' : 'Theoretical'),
    h('h2', { id: 'break-even-title' }, bench.title),
    h('p', null, bench.description))));
  const card = h('div', { class: 'card card-pad' });
  container.append(card);
  const colors = ['var(--v1)', 'var(--v2)', 'var(--v3)', 'var(--v4)', 'var(--v5)', 'var(--v0)'];

  function render() {
    const selected = bench.series.filter(serie => st.series.includes(serie.id));
    const sizes = [...new Set(bench.series.flatMap(serie => serie.points.map(p => p.x)))].sort((a, b) => a - b);
    const query = st.queryN;
    const queryMeasured = query === undefined || sizes.includes(query);
    const controls = h('div', { class: 'chart-controls' },
      h('div', { class: 'variant-chips', role: 'group', 'aria-label': 'Workload series' }, bench.series.map((serie, index) => h('button', {
        class: 'vchip', style: { '--chip': colors[index % colors.length] }, 'aria-pressed': String(st.series.includes(serie.id)),
        on: { click: () => ctx.set({ series: st.series.includes(serie.id) ? st.series.filter(id => id !== serie.id) : [...st.series, serie.id] }) },
      }, h('span', { class: 'swatch', style: { background: colors[index % colors.length] } }), serie.label))),
      h('label', { class: 'small' }, 'Ask about size ', h('input', { class: 'select', type: 'number', min: '1', max: '1000000', value: query ?? '', style: { width: '110px' }, 'aria-label': 'Collection size to inspect',
        on: { change: event => ctx.set({ queryN: event.target.value ? Number(event.target.value) : undefined }) } })));
    const op = bench.operatingPoint && bench.series.find(serie => serie.lookups === bench.operatingPoint.lookups)?.points.find(p => p.x === bench.operatingPoint.n);
    const operatingNote = op ? h('p', { class: 'operating' }, h('b', null, `At the operating point (${op.x} products, ${bench.operatingPoint.lookups} lookups per edit): `),
      op.ci.high < 1 ? `${bench.variants.candidate} took ${op.ci.ratio.toFixed(2)}× the time of ${bench.variants.reference} (95% interval ${op.ci.low.toFixed(2)}–${op.ci.high.toFixed(2)}), so it was reliably faster.`
        : op.ci.low > 1 ? `${bench.variants.candidate} took ${op.ci.ratio.toFixed(2)}× the time of ${bench.variants.reference} (95% interval ${op.ci.low.toFixed(2)}–${op.ci.high.toFixed(2)}), so it was reliably slower.`
          : `the interval for the ratio (${op.ci.low.toFixed(2)}–${op.ci.high.toFixed(2)}) includes parity, so no difference was established.`) : null;
    const verdicts = h('ul', { class: 'bullets', style: { 'margin-top': '12px' } }, selected.map(serie => h('li', null, h('b', null, `${serie.label}: `), serie.breakEven.established
      ? `break-even between ${serie.breakEven.between[0]} and ${serie.breakEven.between[1]} elements. ${serie.breakEven.reason}`
      : `no precise break-even established. ${serie.breakEven.reason}`)));
    const rows = selected.reduce((sum, serie) => sum + serie.points.length, 0);
    const table = h('details', { class: 'depth-developer measured-values', style: { 'margin-top': '16px' } },
      h('summary', null, `Measured values (${rows} points)`),
      h('div', { class: 'matrix-wrap' }, h('table', { class: 'tradeoff' },
      h('thead', null, h('tr', null, h('th', null, 'Series'), h('th', null, 'n'), h('th', null, `${bench.variants.reference} median (${bench.unit})`), h('th', null, `${bench.variants.candidate} median`), h('th', null, 'Ratio (95% CI)'), h('th', { class: 'depth-internals' }, 'IQR (ref / alt)'), h('th', { class: 'depth-internals' }, 'Samples'))),
      h('tbody', null, selected.flatMap(serie => serie.points.map(p => h('tr', { style: query === p.x ? { background: 'var(--accent-wash)' } : null },
        h('td', null, serie.label), h('td', { class: 'mono' }, String(p.x)),
        h('td', { class: 'mono' }, p.reference.median.toFixed(3)), h('td', { class: 'mono' }, p.candidate.median.toFixed(3)),
        h('td', { class: 'mono' }, `${p.ci.ratio.toFixed(2)} (${p.ci.low.toFixed(2)}–${p.ci.high.toFixed(2)})`),
        h('td', { class: 'mono depth-internals' }, `${p.reference.iqr.toFixed(3)} / ${p.candidate.iqr.toFixed(3)}`),
        h('td', { class: 'mono depth-internals' }, String(p.reference.n)))))))));
    fill(card,
      controls,
      !queryMeasured ? h('div', { class: 'stale', role: 'status' }, h('strong', null, `n = ${query} was not measured. `),
        'No value is interpolated or extrapolated for it. Re-run the benchmark with that size to measure it:', h('div', { class: 'cmd', style: { 'margin-top': '8px' } }, h('code', null, `${bench.rerun} --sizes ${[...new Set([...sizes, query])].sort((a, b) => a - b).join(',')}`))) : null,
      selected.length ? h('figure', { class: 'chart' }, ratioChart(selected, selected.map(serie => colors[bench.series.indexOf(serie) % colors.length]), bench.operatingPoint),
        h('figcaption', { class: 'small muted' }, `Points are measured medians of ${bench.samples} interleaved samples per size. Bands are 95% percentile-bootstrap intervals for the ratio of medians. Lines between points connect measurements; they are not estimates.`)) : h('p', { class: 'muted' }, 'Select a series.'),
      operatingNote,
      verdicts,
      table,
      h('p', { class: 'small muted', style: { 'margin-top': '14px' } }, bench.method),
      h('p', { class: 'small muted depth-internals' }, `Environment: ${bench.environment}`));
  }
  render();
  const rerun = mountRerun(container, ctx, { id: 'break-even-rerun-command' });
  return {
    update(keys) {
      if (keys.some(key => ['series', 'queryN'].includes(key))) render();
      rerun.update?.(keys);
    },
  };
}
