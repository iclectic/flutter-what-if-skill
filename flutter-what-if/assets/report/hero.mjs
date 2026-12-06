import { h, formatDate } from '#ui';
import { outcomeLabels } from '#outcome';

export function runBadge(record) {
  const status = record.run.status;
  if (status === 'executed') return h('span', { class: 'mode-badge recorded', title: 'Observations recorded during a real flutter test run and replayed here' }, '● Recorded replay');
  if (record.run.kind === 'theoretical') return h('span', { class: 'mode-badge theoretical' }, 'Theoretical illustration');
  return h('span', { class: 'mode-badge not-executed' }, `◌ ${status.replace('-', ' ')}`);
}

export function mountHero(main, ctx) {
  const { record, experiment, analysis } = ctx;
  const run = record.run;
  const tests = run.tests ?? [];
  const passed = tests.filter(test => test.result === 'success').length;
  const level = experiment.levels?.[ctx.depth];
  const outcomeList = h('ul', null, experiment.variants.map(variant => {
    const outcome = analysis.outcomes[variant.id];
    return h('li', null,
      h('span', { class: 'swatch', style: { background: ctx.color(variant.id) } }),
      h('button', {
        on: { click: () => { if (variant.id !== experiment.baseline) ctx.set({ variant: variant.id }); ctx.goTo('replay'); } },
        'aria-label': `${variant.label}: ${outcomeLabels[outcome.class]}. Open in replay.`,
      }, h('span', { class: 'vname' }, variant.label), h('span', { class: 'vclass' }, outcomeLabels[outcome.class])));
  }));
  const hero = h('div', { class: 'hero' },
    h('div', null,
      h('p', { class: 'kicker' }, experiment.laboratory ? `Laboratory ${experiment.laboratory}` : 'Experiment', h('span', { class: 'dot' }), experiment.mode.replace(/-/g, ' '), h('span', { class: 'dot' }), runBadge(record)),
      h('h1', { class: 'question' }, h('q', null, experiment.question)),
      experiment.summary ? h('p', { class: 'lede' }, experiment.summary) : null,
      level ? h('div', { class: 'level-note' }, h('strong', null, ctx.depth === 'beginner' ? 'In plain terms. ' : ctx.depth === 'developer' ? 'For developers. ' : 'Framework internals. '), level) : null,
      h('div', { class: 'provenance' },
        run.environment?.flutter ? h('span', null, 'Flutter ', h('b', null, run.environment.flutter.version), ' · Dart ', h('b', null, run.environment.flutter.dart)) : null,
        h('span', null, 'Captured ', h('b', null, formatDate(run.capturedAt))),
        tests.length ? h('span', null, h('b', null, `${passed}/${tests.length}`), ' tests passed') : null,
        run.status !== 'executed' && run.reason ? h('span', null, h('b', null, run.reason)) : null)),
    h('aside', { class: 'verdict', 'aria-label': 'Outcome' },
      h('div', { class: 'verdict-head' },
        h('p', { class: 'label' }, 'Outcome'),
        h('h2', null, outcomeLabels[analysis.conclusion.class]),
        h('p', null, analysis.conclusion.text)),
      outcomeList));
  main.append(hero);
  return {};
}
