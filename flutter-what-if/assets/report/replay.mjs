import { h, fill, icon } from '#ui';
import { outcomeLabels } from '#outcome';

const causeText = {
  beginner: { initial: 'built for the first time', scheduled: 'its own data changed', parent: 'its parent rebuilt it' },
  developer: { initial: 'initial build', scheduled: 'scheduled (dirty)', parent: 'parent update' },
  internals: { initial: 'mount → first build', scheduled: 'dirty → buildScope', parent: 'updateChild → update(force)' },
};

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function workloadsOf(record) {
  return Object.keys(record.traces ?? {});
}

export function mountReplay(container, ctx) {
  const { record, experiment, analysis } = ctx;
  const workloads = workloadsOf(record);
  const st = ctx.state;
  st.workload ??= workloads.includes(analysis.primaryWorkload) ? analysis.primaryWorkload : workloads[0];
  st.variant ??= ctx.alternatives.find(v => record.traces?.[st.workload]?.[v.id])?.id ?? ctx.alternatives[0]?.id;
  st.step ??= 0;
  st.layout ??= 'pair';

  container.append(h('div', { class: 'section-head' },
    h('div', null,
      h('p', { class: 'kicker' }, 'Replay', h('span', { class: 'dot' }), record.run.status === 'executed' ? 'Recorded flutter test observations' : 'No recorded execution'),
      h('h2', { id: 'replay-title' }, 'The same interactions, replayed against each implementation'),
      h('p', null, 'Each step is one semantic user interaction. Variants are aligned by interaction, not by internal event, because implementations legitimately do different amounts of internal work.'))));

  if (!workloads.length) {
    container.append(h('div', { class: 'card card-pad' },
      h('p', null, 'This evidence record contains no traces, so there is nothing to replay. Nothing has been simulated in their place.'),
      record.run.reason ? h('p', { class: 'muted small' }, record.run.reason) : null,
      h('p', { class: 'small' }, 'Run the experiment where Flutter is available:'),
      h('div', { class: 'cmd' }, h('code', null, record.run.reproduce?.[0] ?? 'node scripts/run.mjs --lab <id>'))));
    return {};
  }

  const card = h('div', { class: 'card replay' });
  container.append(card);
  const toolbar = h('div', { class: 'replay-toolbar' });
  const transport = h('div', { class: 'transport' });
  const timeline = h('div', { class: 'timeline', role: 'list', 'aria-label': 'Interaction timeline' });
  const notes = h('div');
  const panes = h('div', { class: 'panes' });
  const matrixCard = h('div', { class: 'card card-pad', style: { 'margin-top': '16px' } });
  card.append(toolbar, transport, timeline, notes, panes);
  container.append(matrixCard);

  const traces = () => record.traces[st.workload] ?? {};
  const reference = () => traces()[experiment.baseline];
  const steps = () => reference()?.steps ?? Object.values(traces())[0].steps;
  const shown = () => st.layout === 'all'
    ? experiment.variants.filter(v => traces()[v.id]).map(v => v.id)
    : [experiment.baseline, st.variant].filter(id => traces()[id]);
  const divergence = () => (analysis.workloads[st.workload]?.divergence ?? {})[st.variant];
  const interactionMeta = index => experiment.workloads.find(w => w.id === st.workload)?.interactions?.[index - 1];

  let timer = null;
  const stop = () => { clearInterval(timer); timer = null; playButton.setAttribute('aria-pressed', 'false'); playButton.setAttribute('aria-label', 'Play'); fill(playButton, icon('play')); };
  const seek = value => ctx.set({ step: Math.max(0, Math.min(steps().length - 1, value)) });
  const playButton = h('button', {
    class: 'icon-button', 'aria-label': 'Play', 'aria-pressed': 'false',
    on: { click: () => {
      if (timer) return stop();
      if (st.step >= steps().length - 1) seek(0);
      playButton.setAttribute('aria-pressed', 'true'); playButton.setAttribute('aria-label', 'Pause'); fill(playButton, icon('pause'));
      timer = setInterval(() => { if (st.step >= steps().length - 1) stop(); else seek(st.step + 1); }, 1100);
    } },
  }, icon('play'));
  const scrub = h('input', { class: 'scrub', type: 'range', min: '0', step: '1', 'aria-label': 'Scrub through interactions', on: { input: event => seek(Number(event.target.value)) } });
  const readout = h('span', { class: 'step-readout', 'aria-live': 'polite' });
  transport.append(
    h('button', { class: 'icon-button', 'aria-label': 'Previous interaction', on: { click: () => { stop(); seek(st.step - 1); } } }, icon('prev')),
    playButton,
    h('button', { class: 'icon-button', 'aria-label': 'Next interaction', on: { click: () => { stop(); seek(st.step + 1); } } }, icon('next')),
    scrub, readout);
  card.addEventListener('keydown', event => {
    if (event.target.matches('input, select, textarea')) return;
    if (event.key === 'ArrowRight') { event.preventDefault(); stop(); seek(st.step + 1); }
    if (event.key === 'ArrowLeft') { event.preventDefault(); stop(); seek(st.step - 1); }
  });

  function renderToolbar() {
    const chips = h('div', { class: 'variant-chips', role: 'group', 'aria-label': 'Alternative to compare with the baseline' },
      ctx.alternatives.filter(v => traces()[v.id]).map(variant => h('button', {
        class: 'vchip', style: { '--chip': ctx.color(variant.id) }, 'aria-pressed': String(st.layout === 'pair' && st.variant === variant.id),
        on: { click: () => ctx.set({ variant: variant.id, layout: 'pair' }) },
      }, h('span', { class: 'swatch', style: { background: ctx.color(variant.id) } }), variant.label)));
    const all = h('button', { class: 'vchip', 'aria-pressed': String(st.layout === 'all'), on: { click: () => ctx.set({ layout: st.layout === 'all' ? 'pair' : 'all' }) } }, 'All side by side');
    const workloadSelect = workloads.length > 1 ? h('label', { class: 'small muted' }, 'Workload ',
      h('select', { class: 'select', on: { change: event => ctx.set({ workload: event.target.value, step: 0 }) } },
        workloads.map(id => {
          const option = h('option', { value: id }, ctx.workloadLabel(id));
          option.selected = id === st.workload;
          return option;
        }))) : null;
    fill(toolbar, h('span', { class: 'small muted' }, 'Compare baseline with'), chips, all, h('span', { class: 'toolbar-spacer' }), workloadSelect);
  }

  function renderTimeline() {
    const d = st.layout === 'pair' ? divergence() : null;
    fill(timeline, ...steps().map((step, index) => {
      const marks = h('span', { class: 'tmark', 'aria-hidden': 'true' },
        d?.observable?.step === index ? h('i', { class: 'obs', title: 'Earliest observable divergence' }) : null,
        d?.internal?.step === index ? h('i', { class: 'int', title: 'Earliest internal divergence' }) : null);
      const meta = interactionMeta(index);
      const extra = [d?.observable?.step === index ? 'earliest observable divergence' : '', d?.internal?.step === index ? 'earliest internal divergence' : ''].filter(Boolean).join(', ');
      return h('button', {
        class: 'tstep', role: 'listitem', 'aria-current': index === st.step ? 'step' : null,
        'aria-label': `Step ${index}: ${step.label}${extra ? ` (${extra})` : ''}`,
        on: { click: () => { stop(); seek(index); } },
      }, marks, h('span', { class: 'tnum' }, String(index).padStart(2, '0')), h('span', { class: 'tlabel' }, step.label),
        meta?.milestone ? h('span', { class: 'milestone' }, meta.milestone) : null);
    }));
    timeline.querySelector('[aria-current=step]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }

  function renderNotes() {
    const d = st.layout === 'pair' ? divergence() : null;
    const label = ctx.label(st.variant);
    const parts = [];
    if (d?.observable) {
      const o = d.observable;
      parts.push(h('div', { class: 'divergence-note' },
        h('strong', null, `Earliest observable divergence at step ${o.step} · ${steps()[o.step].label}`),
        h('span', null, `The ${o.key} observation of ${label} differs from the baseline here${o.step > 0 && d.internal && d.internal.step < o.step ? `, ${o.step - d.internal.step} step(s) after the internal work first diverged` : ''}.`),
        o.step !== st.step ? h('button', { class: 'button', on: { click: () => seek(o.step) } }, 'Show this step') : null));
    } else if (d && st.layout === 'pair') {
      parts.push(h('div', { class: 'divergence-note internal' }, h('strong', null, 'No observable divergence in this workload.'),
        h('span', null, 'Matching observations across a finite workload do not prove the implementations equivalent for every input.')));
    }
    if (d?.internal && ctx.depth !== 'beginner') {
      parts.push(h('div', { class: 'divergence-note internal' },
        h('strong', null, `Internal work first differs at step ${d.internal.step} · ${steps()[d.internal.step].label}`),
        h('span', null, [d.internal.removed.length ? `Baseline only: ${d.internal.removed.join(', ')}.` : '', d.internal.added.length ? ` ${label} only: ${d.internal.added.join(', ')}.` : ''].join(''))));
    }
    fill(notes, ...parts);
  }

  function eventRow(event) {
    const words = causeText[ctx.depth] ?? causeText.developer;
    const ids = ctx.depth === 'internals'
      ? [`#${event.seq}`, event.element ? `E${event.element}` : '', event.state ? `S${event.state}` : '', event.type === 'build' && event.sameConfiguration ? 'same config' : '', event.tUs !== undefined ? `${(event.tUs / 1000).toFixed(0)} ms` : ''].filter(Boolean).join(' · ')
      : event.state && ctx.depth === 'developer' ? `State #${event.state}` : '';
    if (event.type === 'build') {
      return h('div', { class: 'ev', title: `${event.label}: ${words[event.cause]}` },
        h('span', { class: `pip cause-${event.cause}` }), h('span', null, h('b', null, event.label), h('span', { class: 'muted' }, ` — ${words[event.cause]}`)), h('span', { class: 'meta' }, ids));
    }
    if (event.type === 'lifecycle') {
      return h('div', { class: 'ev lifecycle' }, h('span', { class: 'pip', style: { background: 'var(--warn)' } }), h('span', null, h('b', null, event.label), ` ${event.event}()`), h('span', { class: 'meta' }, ids || `State #${event.state}`));
    }
    if (event.type === 'paint') {
      return h('div', { class: 'ev' }, h('span', { class: 'pip', style: { background: 'var(--cause-parent)' } }), h('span', null, h('b', null, event.label), h('span', { class: 'muted' }, ' — debug paint (not a frame time)')), h('span', { class: 'meta' }, event.source === 'auto' ? 'auto' : ids));
    }
    return h('div', { class: 'ev effect' }, h('span', { class: 'pip', style: { background: 'var(--changed)' } }), h('span', null, h('b', null, event.label), event.detail ? h('span', { class: 'muted' }, ` ${JSON.stringify(event.detail)}`) : null), h('span', { class: 'meta' }, ids));
  }

  function pane(variantId) {
    const trace = traces()[variantId];
    const step = trace.steps[st.step];
    const base = reference()?.steps[st.step];
    const isBase = variantId === experiment.baseline;
    const visible = step?.observations.visible;
    const baseVisible = base?.observations.visible;
    const lines = visible ? visible.map((text, index) => h('div', {
      class: `vt${!isBase && baseVisible && baseVisible[index] !== text ? ' diff' : ''}`,
      title: !isBase && baseVisible && baseVisible[index] !== text ? `Baseline shows “${baseVisible[index] ?? '(nothing)'}”` : null,
    }, text)) : [h('div', { class: 'vt empty' }, step?.id === 'unmount' ? 'Screen removed' : 'No visible text recorded')];
    if (!isBase && visible && baseVisible && baseVisible.length > visible.length) lines.push(h('div', { class: 'vt diff' }, `${baseVisible.length - visible.length} baseline line(s) missing`));
    const errors = step?.observations.errors ?? [];
    const events = step?.events ?? [];
    const outcome = analysis.outcomes[variantId];
    return h('article', { class: 'pane', 'aria-label': `${ctx.label(variantId)} at step ${st.step}` },
      h('div', { class: 'pane-head' },
        h('span', { class: 'swatch', style: { background: ctx.color(variantId) } }),
        h('h3', null, ctx.label(variantId)),
        h('span', { class: 'role small muted' }, isBase ? 'Baseline' : outcomeLabels[outcome?.class] ?? '')),
      h('div', { class: 'pane-body' },
        h('figure', null,
          h('div', { class: 'device' }, h('div', { class: 'device-screen' }, lines)),
          h('figcaption', { class: 'device-caption' }, 'Visible text recorded by the widget test after this step. Not a screenshot.')),
        h('div', { class: 'events' },
          h('h4', null, (() => {
            const builds = events.filter(e => e.type === 'build').length;
            const paints = events.filter(e => e.type === 'paint').length;
            const parts = [`${builds} build${builds === 1 ? '' : 's'}`];
            if (paints) parts.push(`${paints} debug paint${paints === 1 ? '' : 's'}`);
            return `Recorded during this step · ${parts.join(' · ')}`;
          })()),
          events.length ? events.map(eventRow) : h('div', { class: 'ev none' }, 'No instrumented work happened.'),
          errors.map(error => h('div', { class: 'ev', style: { background: 'var(--fail-wash)' } }, h('span', { class: 'pip', style: { background: 'var(--fail)' } }), h('span', null, error), h('span'))),
          step?.observations.effects?.length && ctx.depth !== 'beginner' ? h('p', { class: 'small muted' }, `Effects: ${step.observations.effects.join(' · ')}`) : null),
        treeView(step, ctx)));
  }

function treeForest(step) {
  const nodes = step?.observations?.tree;
  if (!Array.isArray(nodes) || !nodes.length) return null;
  const byId = new Map(nodes.map(node => [node.element, { ...node, children: [] }]));
  const roots = [];
  for (const node of byId.values()) {
    const parent = node.parent != null ? byId.get(node.parent) : null;
    if (parent) parent.children.push(node);
    else roots.push(node);
  }
  return roots;
}

function treeView(step, ctx) {
  const forest = treeForest(step);
  const built = new Set((step?.events ?? []).filter(event => event.type === 'build').map(event => event.element));
  if (!forest) {
    return h('div', { class: 'tree' },
      h('h4', null, 'Element tree'),
      h('p', { class: 'small muted' }, 'This recording has no parent links. Re-run the experiment with the current probe to see the tree.'));
  }
  const renderNode = node => h('li', { class: `tnode${built.has(node.element) ? ' built' : ''}${node.instrumented === false ? ' ghost' : ''}` },
    h('span', { class: 'tlabel' }, node.label),
    ctx.depth === 'internals' ? h('span', { class: 'meta' }, [`E${node.element}`, node.state ? `S${node.state}` : '', built.has(node.element) ? 'built' : ''].filter(Boolean).join(' · ')) : null,
    node.children.length ? h('ul', null, node.children.map(renderNode)) : null);
  return h('div', { class: 'tree' },
    h('h4', null, 'Element tree after this step'),
    h('p', { class: 'small muted' }, 'Instrumented widgets only, plus the parent that contains them. Highlighted nodes built during this step. Not a live Flutter tree.'),
    h('ul', { class: 'troot' }, forest.map(renderNode)));
}

  function renderPanes() {
    const ids = shown();
    panes.style.setProperty('--panes', String(Math.min(ids.length, st.layout === 'all' ? 2 : 2)));
    fill(panes, ...ids.map(pane));
    scrub.max = String(steps().length - 1);
    scrub.value = String(st.step);
    readout.textContent = `Step ${st.step} of ${steps().length - 1}`;
  }

  function renderMatrix() {
    const variantId = st.variant;
    const variantTrace = traces()[variantId];
    const baseTrace = reference();
    const labels = [...new Set([baseTrace, variantTrace].flatMap(trace => trace?.steps.flatMap(step => step.events.filter(e => e.type === 'build').map(e => e.label)) ?? []))];
    const count = (trace, index, label) => trace?.steps[index]?.events.filter(e => e.type === 'build' && e.label === label) ?? [];
    const dominant = events => ['scheduled', 'parent', 'initial'].find(cause => events.some(e => e.cause === cause));
    const head = h('tr', null, h('th', { scope: 'col', class: 'sr-only' }, 'Widget'), steps().map((step, index) =>
      h('th', { scope: 'col', class: index === st.step ? 'current' : null },
        h('button', { class: 'tstep', style: { border: '0', padding: '0', 'min-width': '0' }, 'aria-label': `Show step ${index}: ${step.label}`, on: { click: () => { stop(); seek(index); } } }, String(index).padStart(2, '0')))));
    const rows = labels.map(label => h('tr', null, h('th', { scope: 'row' }, label), steps().map((_, index) => {
      const v = count(variantTrace, index, label);
      const b = count(baseTrace, index, label);
      const differs = v.length !== b.length;
      return h('td', { class: index === st.step ? 'current' : null, title: `${label}, step ${index}: ${ctx.label(variantId)} ${v.length}, baseline ${b.length}` },
        h('span', { class: 'cell' },
          differs ? h('i', { class: `ref ${b.length ? `cause-${dominant(b)}` : 'zero'}`, 'aria-label': `baseline ${b.length}` }, String(b.length)) : null,
          h('i', { class: v.length ? `cause-${dominant(v)}` : 'zero', 'aria-label': `${ctx.label(variantId)} ${v.length}` }, v.length ? String(v.length) : '·')));
    })));
    fill(matrixCard,
      h('div', { class: 'section-head', style: { 'margin-bottom': '8px' } },
        h('div', null, h('p', { class: 'label' }, 'Build execution matrix'),
          h('h3', null, `${ctx.label(variantId)} compared with the baseline`),
          h('p', { class: 'small muted' }, 'Each cell counts executions of an instrumented build method during one step. Where the counts differ, the faded number is the baseline. Colour shows why the build ran.'))),
      h('div', { class: 'matrix-wrap' }, h('table', { class: 'matrix' }, h('thead', null, head), h('tbody', null, rows))),
      h('div', { class: 'matrix-key legend' },
        h('span', null, h('i', { class: 'pip cause-scheduled' }), 'Scheduled: marked dirty by setState, a Listenable or a dependency'),
        h('span', null, h('i', { class: 'pip cause-parent' }), 'Parent update: a new configuration from the parent'),
        h('span', null, h('i', { class: 'pip cause-initial' }), 'Initial build'),
        h('span', { class: 'depth-internals' }, 'Cause is read from Element.dirty during build: true for scheduled rebuilds, false for forced parent updates. An element that is dirty and updated in the same frame is counted once, as scheduled.')));
  }

  const renderAll = () => { renderToolbar(); renderTimeline(); renderNotes(); renderPanes(); renderMatrix(); };
  renderAll();
  return {
    update(keys) {
      if (keys.includes('variant') || keys.includes('layout') || keys.includes('workload')) return renderAll();
      if (keys.includes('step')) { renderTimeline(); renderPanes(); renderMatrix(); }
    },
  };
}
