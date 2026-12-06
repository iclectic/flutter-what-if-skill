import { h, fill, s, link, icon, download } from '#ui';

export const supportLabels = {
  'supported:test': 'Supported by an executable test',
  'supported:observed': 'Directly observed',
  contradicted: 'Contradicted by this run',
  documented: 'Supported by framework documentation',
  inferred: 'Statically inferred',
  hypothetical: 'Hypothetical',
  unresolved: 'Unresolved',
  unverified: 'Not verified in this record',
};

const markerColors = {
  supported: 'var(--pass)', contradicted: 'var(--fail)', documented: 'var(--accent)', inferred: 'var(--warn)',
  hypothetical: 'var(--na)', unverified: 'var(--na)', unresolved: 'var(--fail)',
};

const supportKey = edge => edge.support === 'supported' ? `supported:${edge.evidence}` : edge.support;
const supportClass = edge => `ev-${edge.support}`;
const applies = (edge, variant) => !variant || !edge.variants || edge.variants.includes(variant);

const NODE_W = 196;
const NODE_H = 62;
const COL = 250;
const ROW = 104;

export function layout(graph) {
  const layers = new Map();
  for (const node of graph.nodes) {
    if (!layers.has(node.layer)) layers.set(node.layer, []);
    layers.get(node.layer).push(node);
  }
  const maxRows = Math.max(...[...layers.values()].map(list => list.length));
  const positions = new Map();
  for (const [layer, list] of layers) {
    const offset = ((maxRows - list.length) * ROW) / 2;
    list.forEach((node, index) => positions.set(node.id, { x: 24 + layer * COL, y: 30 + offset + index * ROW }));
  }
  const width = 24 * 2 + (Math.max(...layers.keys()) * COL) + NODE_W;
  const height = 30 * 2 + maxRows * ROW - (ROW - NODE_H);
  return { positions, width, height };
}

function edgePath(from, to, offset) {
  if (to.x > from.x) {
    const x1 = from.x + NODE_W; const y1 = from.y + NODE_H / 2 + offset;
    const x2 = to.x - 6; const y2 = to.y + NODE_H / 2 + offset;
    const mid = (x1 + x2) / 2;
    return `M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`;
  }
  const x1 = from.x + NODE_W / 2 + offset; const y1 = from.y + (to.y > from.y ? NODE_H : 0);
  const x2 = to.x + NODE_W / 2 + offset; const y2 = to.y + (to.y > from.y ? -6 : NODE_H + 6);
  return `M ${x1} ${y1} C ${x1} ${(y1 + y2) / 2}, ${x2} ${(y1 + y2) / 2}, ${x2} ${y2}`;
}

const wrapText = (text, max) => {
  const words = text.split(/\s+/);
  const lines = [''];
  for (const word of words) {
    const line = lines.at(-1);
    if ((line + ' ' + word).trim().length > max && line) lines.push(word); else lines[lines.length - 1] = (line + ' ' + word).trim();
  }
  return lines.slice(0, 2).map((line, i, all) => i === 1 && lines.length > 2 ? `${line}…` : line);
};

export function graphSvg(graph, edges, { variant, selected, onSelect }) {
  const { positions, width, height } = layout(graph);
  const parallel = new Map();
  const markers = ['supported', 'contradicted', 'documented', 'inferred', 'hypothetical', 'unresolved', 'unverified'].map(kind =>
    s('marker', { id: `arrow-${kind}`, viewBox: '0 0 10 10', refX: '8', refY: '5', markerWidth: '7', markerHeight: '7', orient: 'auto-start-reverse' },
      s('path', { d: 'M 0 1 L 9 5 L 0 9 z', style: { fill: markerColors[kind], stroke: 'none' } })));
  const edgeNodes = edges.map((edge, index) => {
    const key = `${edge.from}>${edge.to}`;
    const nth = parallel.get(key) ?? 0;
    parallel.set(key, nth + 1);
    const total = edges.filter(e => e.from === edge.from && e.to === edge.to).length;
    const offset = (nth - (total - 1) / 2) * 9;
    const d = edgePath(positions.get(edge.from), positions.get(edge.to), offset);
    const active = applies(edge, variant);
    return s('g', {
      class: `gedge${active ? '' : ' dim'}`, tabindex: active ? '0' : '-1', role: 'button',
      'aria-pressed': String(selected === `edge:${index}`),
      'aria-label': `${edge.label}. ${supportLabels[supportKey(edge)]}.`,
      on: { click: () => onSelect(`edge:${index}`), keydown: event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(`edge:${index}`); } } },
    },
    s('title', null, `${edge.label} — ${supportLabels[supportKey(edge)]}`),
    s('path', { class: `line ${supportClass(edge)}`, d, 'marker-end': `url(#arrow-${edge.support})` }),
    s('path', { class: 'hit', d }));
  });
  const nodeNodes = graph.nodes.map(node => {
    const p = positions.get(node.id);
    const lines = wrapText(node.detail ?? '', 34);
    return s('g', {
      class: 'gnode', tabindex: '0', role: 'button', 'aria-pressed': String(selected === `node:${node.id}`), 'aria-label': `${node.label}. ${node.detail ?? ''}`,
      on: { click: () => onSelect(`node:${node.id}`), keydown: event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(`node:${node.id}`); } } },
    },
    s('rect', { x: p.x, y: p.y, width: NODE_W, height: NODE_H, rx: '9' }),
    s('text', { x: p.x + 14, y: p.y + 23 }, node.label),
    lines.map((line, i) => s('text', { class: 'gdetail', x: p.x + 14, y: p.y + 40 + i * 13 }, line)));
  });
  return s('svg', { viewBox: `0 0 ${width} ${height}`, role: 'group', 'aria-label': 'Intervention graph', style: { 'max-width': `${Math.round(width * 1.1)}px` } },
    s('defs', null, markers), edgeNodes, nodeNodes);
}

function exportSvg(svg, name) {
  const clone = svg.cloneNode(true);
  const source = [svg, ...svg.querySelectorAll('*')];
  const target = [clone, ...clone.querySelectorAll('*')];
  source.forEach((node, index) => {
    const style = getComputedStyle(node);
    for (const property of ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'opacity', 'font-family', 'font-size', 'font-weight']) {
      target[index].setAttribute(property, style.getPropertyValue(property));
    }
    target[index].removeAttribute('class');
    target[index].removeAttribute('tabindex');
  });
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  download(name, new XMLSerializer().serializeToString(clone), 'image/svg+xml');
}

export function mountGraph(container, ctx) {
  const { experiment, analysis } = ctx;
  const st = ctx.state;
  st.graphVariant ??= null;
  const edges = analysis.graph;
  container.append(h('div', { class: 'section-head' }, h('div', null,
    h('p', { class: 'kicker' }, 'Intervention graph'),
    h('h2', { id: 'graph-title' }, 'How the decision propagates'),
    h('p', null, 'Each arrow is a claimed causal step. Its line style says how well this record supports it. Hypothetical and unresolved steps state the evidence that would be needed to settle them.'))));
  const card = h('div', { class: 'card' });
  container.append(card);

  function inspector() {
    const selected = st.graphSelection;
    const parts = [];
    if (selected?.startsWith('edge:')) {
      const edge = edges[Number(selected.slice(5))];
      const from = experiment.graph.nodes.find(n => n.id === edge.from);
      const to = experiment.graph.nodes.find(n => n.id === edge.to);
      parts.push(
        h('p', { class: 'label' }, `${from.label} → ${to.label}`),
        h('h3', null, edge.label),
        h('p', null, h('span', { class: `status ${edge.support === 'supported' ? 'passed' : edge.support === 'contradicted' ? 'failed' : edge.support === 'documented' ? 'intended' : 'not-tested'}` }, supportLabels[supportKey(edge)])),
        h('p', { class: 'small' }, edge.note),
        edge.claim ? h('p', { class: 'small muted depth-developer' }, 'Claim identifier: ', h('code', null, edge.claim)) : null,
        edge.variants ? h('p', { class: 'small muted' }, `Applies to: ${edge.variants.map(ctx.label).join(', ')}`) : h('p', { class: 'small muted' }, 'Applies to every variant.'),
        edge.needed ? h('div', { class: 'stale' }, h('strong', null, 'Evidence needed: '), edge.needed) : null,
        edge.source ? h('p', { class: 'small' }, link(edge.source, 'Source reference')) : null);
    } else if (selected?.startsWith('node:')) {
      const node = experiment.graph.nodes.find(n => n.id === selected.slice(5));
      const incoming = edges.filter(e => e.to === node.id && applies(e, st.graphVariant));
      const outgoing = edges.filter(e => e.from === node.id && applies(e, st.graphVariant));
      parts.push(h('p', { class: 'label' }, 'Node'), h('h3', null, node.label), h('p', { class: 'small' }, node.detail ?? ''),
        h('p', { class: 'small muted' }, `${incoming.length} incoming and ${outgoing.length} outgoing relationships${st.graphVariant ? ` for ${ctx.label(st.graphVariant)}` : ''}.`));
    } else {
      parts.push(h('p', { class: 'label' }, 'Inspect'), h('p', { class: 'small' }, 'Select an arrow or a node, or tab to it and press Enter.'));
    }
    const key = h('div', { class: 'evidence-key' },
      h('p', { class: 'label' }, 'Line styles'),
      [['supported', 'Observed or test-supported'], ['documented', 'Documented'], ['inferred', 'Statically inferred'], ['hypothetical', 'Hypothetical'], ['unresolved', 'Unresolved'], ['contradicted', 'Contradicted']].map(([kind, text]) =>
        h('div', null, s('svg', { viewBox: '0 0 38 10', 'aria-hidden': 'true' }, s('path', { d: 'M 1 5 H 37', class: `ev-${kind}`, style: { 'stroke-width': '2.2', fill: 'none' } })), text)));
    return h('div', { class: 'inspector' }, h('div', { class: 'inspector-detail', 'aria-live': 'polite' }, parts), key);
  }

  function render() {
    const counts = id => edges.filter(edge => applies(edge, id));
    const chips = h('div', { class: 'variant-chips', role: 'group', 'aria-label': 'Show relationships for' },
      h('button', { class: 'vchip', 'aria-pressed': String(!st.graphVariant), on: { click: () => ctx.set({ graphVariant: null }) } }, 'All variants'),
      experiment.variants.map(variant => h('button', {
        class: 'vchip', style: { '--chip': ctx.color(variant.id) }, 'aria-pressed': String(st.graphVariant === variant.id),
        on: { click: () => ctx.set({ graphVariant: variant.id }) },
      }, h('span', { class: 'swatch', style: { background: ctx.color(variant.id) } }), variant.label, h('span', { class: 'muted small' }, ` ${counts(variant.id).length}`))));
    const svg = graphSvg(experiment.graph, edges, { variant: st.graphVariant, selected: st.graphSelection, onSelect: id => ctx.set({ graphSelection: st.graphSelection === id ? null : id }) });
    const exportButton = h('button', { class: 'button', on: { click: () => exportSvg(svg, `${experiment.id}-intervention-graph.svg`) } }, icon('download'), 'SVG');
    fill(card,
      h('div', { class: 'replay-toolbar' }, chips, h('span', { class: 'toolbar-spacer' }), exportButton),
      h('div', { class: 'graph-layout' }, h('div', { class: 'graph-canvas' }, svg), inspector()));
    const focusKey = st.graphSelection;
    if (focusKey && document.activeElement === document.body) card.querySelector('[aria-pressed=true]')?.focus?.();
  }
  render();
  return { update(keys) { if (keys.some(key => ['graphVariant', 'graphSelection'].includes(key))) render(); } };
}
