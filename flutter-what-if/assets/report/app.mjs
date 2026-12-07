import { h, fill, icon, brandMark, download } from '#ui';
import { mountHero } from '#hero';
import { mountHypothesis } from '#hypothesis';
import { mountReplay } from '#replay';
import { mountContracts } from '#contracts-view';
import { mountMeasures } from '#measures';
import { mountGraph } from '#graph';
import { mountTradeoffs } from '#tradeoffs';
import { mountSource } from '#source';
import { mountCounterexample } from '#counterexample';
import { mountPropertySearch } from '#property-search';
import { mountBreakEven } from '#breakeven';
import { mountEvidence } from '#evidence-view';

const data = JSON.parse(document.getElementById('what-if-data').textContent);
const records = data.records;
const store = (() => { try { return window.localStorage; } catch { return null; } })();
const remembered = key => { try { return store?.getItem(`what-if.${key}`); } catch { return null; } };
const remember = (key, value) => { try { store?.setItem(`what-if.${key}`, value); } catch { /* storage may be disabled */ } };

const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
const initialLab = Math.max(0, records.findIndex(record => `#lab-${record.experiment.id}` === location.hash.split('/')[0]));
const state = {
  lab: initialLab,
  depth: ['beginner', 'developer', 'internals'].includes(remembered('depth')) ? remembered('depth') : data.depth ?? 'developer',
  theme: remembered('theme') ?? (prefersDark ? 'dark' : 'light'),
  present: remembered('present') === '1',
};

const sections = [
  { id: 'hypothesis', title: 'Hypothesis', mount: mountHypothesis },
  { id: 'replay', title: 'Replay', mount: mountReplay, when: r => Object.keys(r.traces ?? {}).length },
  { id: 'counterexample', title: 'Counterexample', mount: mountCounterexample, when: r => r.artifacts?.counterexample },
  { id: 'property-search', title: 'Property search', mount: mountPropertySearch, when: r => r.artifacts?.['property-search'] || r.artifacts?.propertySearch },
  { id: 'break-even', title: 'Break-even', mount: mountBreakEven, when: r => r.artifacts?.benchmark },
  { id: 'contracts', title: 'Contracts', mount: mountContracts, when: r => Object.keys(r.traces ?? {}).length || r.run.status !== 'executed' },
  { id: 'measures', title: 'Measurements', mount: mountMeasures, when: r => r.experiment.measures?.length && Object.keys(r.traces ?? {}).length },
  { id: 'graph', title: 'Intervention graph', mount: mountGraph, when: r => r.experiment.graph },
  { id: 'tradeoffs', title: 'Trade-offs', mount: mountTradeoffs, when: r => r.experiment.tradeoffs?.length },
  { id: 'source', title: 'Source & diff', mount: mountSource, when: r => r.sources?.length },
  { id: 'evidence', title: 'Evidence', mount: mountEvidence },
];

let mounted = [];
let labState = {};
const root = document.getElementById('app');

function applyChrome() {
  document.documentElement.dataset.theme = state.theme;
  document.documentElement.dataset.depth = state.depth;
  document.documentElement.dataset.present = state.present ? 'true' : 'false';
}

function variantPalette(experiment) {
  return Object.fromEntries(experiment.variants.map((variant, index) => [variant.id, `var(--v${index % 6})`]));
}

function context(record) {
  const { experiment, analysis } = record;
  const colors = variantPalette(experiment);
  const ctx = {
    record, experiment, analysis,
    get depth() { return state.depth; },
    state: labState,
    color: id => colors[id] ?? 'var(--v0)',
    label: id => experiment.variants.find(variant => variant.id === id)?.label ?? id,
    variant: id => experiment.variants.find(variant => variant.id === id),
    workloadLabel: id => experiment.workloads.find(workload => workload.id === id)?.label ?? (id === 'counterexample' ? 'Minimised counterexample' : id),
    alternatives: experiment.variants.filter(variant => variant.id !== experiment.baseline),
    set(patch) {
      Object.assign(labState, patch);
      const keys = Object.keys(patch);
      for (const section of mounted) section.update?.(keys);
    },
    goTo(id) { document.getElementById(id)?.scrollIntoView({ block: 'start' }); },
  };
  return ctx;
}

function topbar() {
  const tabs = records.length > 1 ? h('div', { class: 'lab-tabs', role: 'tablist', 'aria-label': 'Laboratories' },
    records.map((record, index) => h('button', {
      class: 'lab-tab', role: 'tab', 'aria-selected': String(index === state.lab),
      on: { click: () => { state.lab = index; history.replaceState(null, '', `#lab-${record.experiment.id}`); render(); window.scrollTo({ top: 0 }); } },
    }, record.experiment.laboratory ? h('span', { class: 'num' }, String(record.experiment.laboratory).padStart(2, '0')) : null, record.experiment.title.replace(/ What-If$/, '')))) : h('div', { class: 'lab-tabs' });
  const depth = h('div', { class: 'segmented', role: 'group', 'aria-label': 'Explanation depth' },
    [['beginner', 'Beginner'], ['developer', 'Developer'], ['internals', 'Internals']].map(([id, label]) =>
      h('button', { 'aria-pressed': String(state.depth === id), on: { click: () => { state.depth = id; remember('depth', id); render(); } } }, label)));
  const theme = h('button', {
    class: 'icon-button', 'aria-label': state.theme === 'dark' ? 'Use light theme' : 'Use dark theme',
    on: { click: () => { state.theme = state.theme === 'dark' ? 'light' : 'dark'; remember('theme', state.theme); applyChrome(); render(); } },
  }, icon(state.theme === 'dark' ? 'sun' : 'moon'));
  const record = records[state.lab];
  const exportButton = h('button', {
    class: 'icon-button', 'aria-label': 'Download this evidence record as JSON',
    on: { click: () => download(`${record.experiment.id}-evidence.json`, JSON.stringify(record, null, 1)) },
  }, icon('download'));
  const present = h('button', {
    class: 'icon-button',
    'aria-label': state.present ? 'Exit presentation mode' : 'Enter presentation mode',
    'aria-pressed': String(state.present),
    on: { click: () => { state.present = !state.present; remember('present', state.present ? '1' : '0'); applyChrome(); render(); } },
  }, icon(state.present ? 'compress' : 'expand'));
  return h('header', { class: 'topbar' },
    h('a', { class: 'brand', href: '#main' }, brandMark(), h('span', null, 'What-If Engine', h('small', null, 'Experiment before you refactor'))),
    tabs,
    h('div', { class: 'top-actions' }, depth, theme, present, exportButton));
}

function render() {
  applyChrome();
  const record = records[state.lab];
  if (labState.__lab !== state.lab) labState = { __lab: state.lab };
  const ctx = context(record);
  const visible = sections.filter(section => !section.when || section.when(record));
  const rail = h('nav', { class: 'rail', 'aria-label': 'Sections' },
    h('p', { class: 'rail-label' }, 'On this page'),
    visible.map(section => h('a', { href: `#${section.id}` }, section.title)));
  const main = h('main', { id: 'main', tabindex: '-1' });
  const hero = mountHero(main, ctx);
  mounted = [hero];
  for (const section of visible) {
    const container = h('section', { class: 'section', id: section.id, 'aria-labelledby': `${section.id}-title` });
    main.append(container);
    mounted.push(section.mount(container, ctx) ?? {});
  }
  main.append(h('footer', { class: 'footer' },
    h('span', null, 'Generated by the flutter-what-if Agent Skill. Recorded replays show observations captured during real flutter test runs; they are not live execution.'),
    h('span', null, `Report schema what-if/evidence@1 · ${records.length} record${records.length === 1 ? '' : 's'}`)));
  fill(root, topbar(), h('div', { class: 'shell' }, rail, main));
  observeRail(rail);
}

function observeRail(rail) {
  if (!('IntersectionObserver' in window)) return;
  const links = new Map([...rail.querySelectorAll('a')].map(a => [a.getAttribute('href').slice(1), a]));
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      for (const link of links.values()) link.removeAttribute('aria-current');
      links.get(entry.target.id)?.setAttribute('aria-current', 'true');
    }
  }, { rootMargin: '-30% 0px -60% 0px' });
  for (const id of links.keys()) { const target = document.getElementById(id); if (target) observer.observe(target); }
}

document.addEventListener('keydown', event => {
  if (event.target.matches('input, select, textarea') || event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.key === 'p' || event.key === 'P') {
    event.preventDefault();
    state.present = !state.present;
    remember('present', state.present ? '1' : '0');
    applyChrome();
    render();
  }
});

render();
