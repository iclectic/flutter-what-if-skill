import { h, highlightDart } from '#ui';

const opText = op => typeof op === 'string' ? op : op.label ?? op.id ?? JSON.stringify(op);

export function mountCounterexample(container, ctx) {
  const { record, experiment } = ctx;
  const search = record.artifacts.counterexample;
  const verification = record.artifacts.regressionVerification ?? [];
  const minimal = search.minimal?.sequence ?? [];
  const kept = new Set();
  for (let i = 0, j = 0; i < (search.original ?? []).length && j < minimal.length; i++) {
    if (JSON.stringify(search.original[i]) === JSON.stringify(minimal[j])) { kept.add(i); j++; }
  }
  container.append(h('div', { class: 'section-head' }, h('div', null,
    h('p', { class: 'kicker' }, 'Counterexample search', h('span', { class: 'dot' }), `seed ${search.seed}`),
    h('h2', { id: 'counterexample-title' }, search.found ? 'A sequence that exposes the difference' : 'No counterexample found within the budget'),
    h('p', null, search.found
      ? `The search explored ${search.explored} interaction sequences against ${ctx.label(search.variant)} and the baseline, stopped at the first divergence, then minimised it by delta debugging.`
      : `${search.explored} sequences were tried without finding a divergence. That bounds the search; it does not prove equivalence.`))));

  const stats = h('div', { class: 'stats-row' },
    h('div', { class: 'stat' }, h('b', null, String(search.explored)), h('span', null, `of ${search.budget} sequences explored`)),
    search.found ? h('div', { class: 'stat' }, h('b', null, String(search.original.length)), h('span', null, 'interactions in the first failure')) : null,
    search.found ? h('div', { class: 'stat' }, h('b', null, String(minimal.length)), h('span', null, search.minimal.oneMinimal ? 'after minimisation (1-minimal)' : 'after minimisation (budget reached)')) : null,
    search.found ? h('div', { class: 'stat' }, h('b', null, String(search.minimal.tests)), h('span', null, 'executions while minimising')) : null);
  const parts = [stats];
  if (search.found) {
    parts.push(
      h('p', { class: 'label', style: { 'margin-top': '22px' } }, 'First failing sequence → minimised'),
      h('div', { class: 'seq', style: { 'margin-top': '8px' } }, search.original.map((op, index) => h('span', { class: `op ${kept.has(index) ? 'kept' : 'dropped'}` }, opText(op)))),
      h('div', { class: 'seq', style: { 'margin-top': '10px' } }, h('span', { class: 'small muted' }, 'Minimal:'), minimal.length ? minimal.map(op => h('span', { class: 'op kept' }, opText(op))) : h('span', { class: 'op' }, 'mount only')),
      h('p', { class: 'small', style: { 'margin-top': '14px' } }, h('b', null, 'Violated contract: '), experiment.contracts.find(c => c.id === search.contract)?.title ?? search.contract, '.', search.failure && search.failure !== search.contract ? ` ${search.failure}` : ''),
      h('p', { class: 'small muted' }, search.minimal.oneMinimal
        ? 'Removing any single remaining interaction makes the failure disappear. Shorter failing sequences may still exist; this is the smallest one found, not a proven global minimum.'
        : 'Minimisation stopped at its execution budget, so the sequence may still contain redundant interactions.'),
      record.traces?.counterexample ? h('button', { class: 'button', style: { 'margin-top': '10px' }, on: { click: () => { ctx.set({ workload: 'counterexample', variant: search.variant, layout: 'pair', step: 0 }); ctx.goTo('replay'); } } }, 'Replay the minimal sequence') : null);
  }
  if (search.others?.length) {
    parts.push(h('p', { class: 'label', style: { 'margin-top': '20px' } }, 'The same search against the other implementations'),
      h('ul', { class: 'tests', style: { 'margin-top': '8px' } }, search.others.map(other => h('li', null,
        h('span', { class: other.found ? 'bad' : 'ok' }, other.found ? '✕' : '✓'),
        h('span', null, other.found
          ? `${ctx.label(other.variant)}: failing schedule found after ${other.explored} schedules (${other.failure}).`
          : `${ctx.label(other.variant)}: no failing schedule in ${other.explored} schedules. This bounds the search; it is not a proof.`)))));
  }
  if (search.generator) parts.push(h('p', { class: 'small muted depth-developer', style: { 'margin-top': '12px' } }, `Generator: ${search.generator} Boundary cases (the empty schedule and the declared workloads) are tried first.`));
  container.append(h('div', { class: 'card card-pad' }, parts));

  const regression = Object.entries(record.artifacts).find(([name]) => name.startsWith('regression--'))?.[1];
  if (regression) {
    const rows = verification.length
      ? h('ul', { class: 'tests', style: { 'margin-top': '10px' } }, verification.map(v => h('li', null,
        h('span', { class: v.confirmed ? 'ok' : 'bad' }, v.confirmed ? '✓' : '✕'),
        h('span', null, `Against ${ctx.label(v.variant)}: expected to ${v.expected}, did ${v.actual}.`))))
      : h('p', { class: 'small muted', style: { 'margin-top': '10px' } }, 'The generated test has not been executed for this record.');
    container.append(h('div', { class: 'card', style: { 'margin-top': '16px' } },
      h('div', { class: 'card-pad' },
        h('p', { class: 'label' }, 'Generated regression test'),
        h('p', { class: 'small', style: { 'margin-top': '6px' } }, 'The engine wrote this test from the minimal sequence and ran it against each implementation in the isolated copy.'),
        rows),
      h('pre', { class: 'code', role: 'region', tabindex: '0', 'aria-label': 'Generated regression test' }, regression.source.replace(/\n$/, '').split('\n').map((line, index) =>
        h('div', { class: 'ln' }, h('span', { class: 'no' }, String(index + 1)), h('span', { class: 'sign' }), h('span', { class: 'tx' }, highlightDart(line)))))));
  }
  return {};
}
