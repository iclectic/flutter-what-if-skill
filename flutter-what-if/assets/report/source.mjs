import { h, fill, icon, download, highlightDart } from '#ui';
import { diffLines, hunks, unifiedDiff } from '#diff';

const buildCall = /WhatIf\.build\(context,\s*'([^']+)'\)/;

export function mountSource(container, ctx) {
  const { record, experiment } = ctx;
  const st = ctx.state;
  const files = new Map(record.sources.map(file => [file.path, file]));
  const mainFile = id => ctx.variant(id)?.files?.[0];
  const variantFiles = new Set(experiment.variants.flatMap(v => v.files));
  const others = record.sources.filter(file => !variantFiles.has(file.path)).map(file => file.path);
  st.sourceTab ??= 'diff';

  container.append(h('div', { class: 'section-head' }, h('div', null,
    h('p', { class: 'kicker' }, 'Source & diff'),
    h('h2', { id: 'source-title' }, 'Exactly what changed'),
    h('p', null, 'The Dart below is the code that ran. Lines whose build methods executed at the current replay step are highlighted, so the code follows the timeline.'))));
  const card = h('div', { class: 'card' });
  container.append(card);

  function builtLabels(variantId) {
    const workload = st.workload ?? Object.keys(record.traces ?? {})[0];
    const step = record.traces?.[workload]?.[variantId]?.steps[st.step ?? 0];
    return new Set((step?.events ?? []).filter(e => e.type === 'build').map(e => e.label));
  }

  function codeLines(content, highlight = new Set()) {
    const lines = content.replace(/\n$/, '').split('\n');
    const lit = new Set();
    lines.forEach((line, index) => {
      const call = buildCall.exec(line);
      if (call && highlight.has(call[1])) lit.add(index);
      const declaration = /^\s*class\s+(\w+)/.exec(line);
      if (declaration && highlight.has(declaration[1])) lit.add(index);
    });
    return h('pre', { class: 'code', role: 'region', tabindex: '0', 'aria-label': 'Source code' }, lines.map((line, index) =>
      h('div', { class: `ln${lit.has(index) ? ' hl' : ''}` }, h('span', { class: 'no' }, String(index + 1)), h('span', { class: 'sign' }), h('span', { class: 'tx' }, highlightDart(line)))));
  }

  function diffView(before, after) {
    const chunks = hunks(diffLines(before.content, after.content), 3);
    const rows = [];
    let lastBefore = 0;
    for (const chunk of chunks) {
      const first = chunk.find(line => line.before)?.before ?? lastBefore;
      if (first - lastBefore > 1) rows.push(h('div', { class: 'gap' }, `⋯ ${first - lastBefore - 1} unchanged lines`));
      for (const line of chunk) {
        rows.push(h('div', { class: `ln ${line.kind === 'added' ? 'add' : line.kind === 'removed' ? 'del' : ''}` },
          h('span', { class: 'no' }, String(line.after ?? line.before)),
          h('span', { class: 'sign' }, line.kind === 'added' ? '+' : line.kind === 'removed' ? '−' : ''),
          h('span', { class: 'tx' }, highlightDart(line.text))));
        if (line.before) lastBefore = line.before;
      }
    }
    const added = chunks.flat().filter(l => l.kind === 'added').length;
    const removed = chunks.flat().filter(l => l.kind === 'removed').length;
    return { view: h('pre', { class: 'code', role: 'region', tabindex: '0', 'aria-label': 'Unified diff' }, rows), added, removed };
  }

  function render() {
    const variantId = st.variant ?? ctx.alternatives[0]?.id;
    const baseFile = files.get(mainFile(experiment.baseline));
    const altFile = files.get(mainFile(variantId));
    const tabs = [
      ['diff', `Diff · ${ctx.label(variantId)}`],
      ...experiment.variants.map(v => [`file:${mainFile(v.id)}`, v.label]),
      ...others.map(path => [`file:${path}`, path.split('/').pop()]),
    ].filter(([id]) => id === 'diff' ? baseFile && altFile : files.has(id.slice(5)));
    if (!tabs.some(([id]) => id === st.sourceTab)) st.sourceTab = tabs[0]?.[0];
    const tablist = h('div', { class: 'source-tabs', role: 'tablist', 'aria-label': 'Source files' }, tabs.map(([id, label]) =>
      h('button', { class: 'source-tab', role: 'tab', 'aria-selected': String(st.sourceTab === id), on: { click: () => ctx.set({ sourceTab: id }) } }, label)));
    let body;
    let foot;
    if (st.sourceTab === 'diff') {
      const { view, added, removed } = diffView(baseFile, altFile);
      body = view;
      foot = h('div', { class: 'source-foot' },
        h('span', null, `${baseFile.path} → ${altFile.path}`), h('span', null, `+${added} −${removed} lines`),
        h('button', { class: 'button', on: { click: () => download(`${experiment.id}-${variantId}.diff`, unifiedDiff(baseFile.content, altFile.content, `a/${baseFile.path}`, `b/${altFile.path}`), 'text/x-diff') } }, icon('download'), 'Download diff'),
        h('span', { class: 'small' }, 'Experimental variant only. Applying it to your application requires your explicit approval.'));
    } else {
      const path = st.sourceTab.slice(5);
      const owner = experiment.variants.find(v => v.files.includes(path));
      const file = files.get(path);
      body = codeLines(file.content, owner ? builtLabels(owner.id) : new Set());
      foot = h('div', { class: 'source-foot' }, h('span', null, path), h('span', { class: 'hash depth-developer' }, `sha256 ${file.sha256.slice(0, 16)}…`),
        owner ? h('span', null, `Highlighted: build methods that ran at step ${st.step ?? 0} in ${owner.label}.`) : null);
    }
    fill(card, tablist, body, foot);
  }
  render();
  return { update(keys) { if (keys.some(key => ['sourceTab', 'variant', 'step', 'workload'].includes(key))) render(); } };
}
