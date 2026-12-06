import { h } from '#ui';

const list = (items, cls) => items?.length ? h('ul', { class: cls ?? 'bullets' }, items.map(item => h('li', null, item))) : h('p', { class: 'muted small' }, 'None recorded.');

export function mountHypothesis(container, ctx) {
  const { hypothesis } = ctx.experiment;
  const row = (title, items, cls, depth) => h('div', { class: depth ? `depth-${depth}` : null }, h('dt', { class: 'label' }, title), h('dd', null, list(items, cls)));
  container.append(
    h('div', { class: 'section-head' },
      h('div', null,
        h('p', { class: 'kicker' }, 'Hypothesis', h('span', { class: 'dot' }), hypothesis.origin === 'agent-generated' ? 'Agent-generated' : 'User-defined'),
        h('h2', { id: 'hypothesis-title' }, 'What we expected, and what would prove us wrong'))),
    h('div', { class: 'hypo' },
      h('div', { class: 'card card-pad' },
        h('p', { class: 'hypo-statement' }, hypothesis.statement),
        h('dl', null,
          h('div', null, h('dt', { class: 'label' }, 'Intervention'), h('dd', null, hypothesis.intervention)),
          h('div', null, h('dt', { class: 'label' }, 'Expected outcome'), h('dd', null, hypothesis.expected)),
          row('Accepted if', hypothesis.acceptance, 'bullets accept'),
          row('Falsified if', hypothesis.falsification, 'bullets falsify'))),
      h('div', { class: 'card card-pad' },
        h('dl', null,
          row('Independent variable', hypothesis.independent),
          row('Dependent variables', hypothesis.dependent, null, 'developer'),
          row('Controlled conditions', hypothesis.controlled, null, 'developer'),
          row('Potential confounders', hypothesis.confounders, null, 'internals'),
          row('Assumptions', hypothesis.assumptions, null, 'internals'),
          ctx.depth === 'beginner' ? h('p', { class: 'small muted' }, 'Switch to Developer or Internals for the controlled conditions and confounding factors behind this experiment.') : null))));
  return {};
}
