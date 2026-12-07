import { h, icon, link, copyText, download, formatDate } from '#ui';
import { supportLabels } from '#graph';
import { decisionReport } from '#decision';
import { outcomeLabels } from '#outcome';
import { mountRerun } from '#rerun-view';

export function mountEvidence(container, ctx) {
  const { record, experiment, analysis } = ctx;
  const run = record.run;
  const env = run.environment ?? {};
  container.append(h('div', { class: 'section-head' }, h('div', null,
    h('p', { class: 'kicker' }, 'Evidence & provenance'),
    h('h2', { id: 'evidence-title' }, 'How to check this yourself'),
    h('p', null, 'Everything above is derived from this record. The commands reproduce it; the hashes identify the exact source that ran.'))));

  const commands = (run.reproduce ?? []).map(command => {
    const button = h('button', { class: 'icon-button', 'aria-label': 'Copy command', on: { click: () => copyText(command, button) } }, icon('copy'));
    return h('div', { class: 'cmd' }, h('code', null, command), button);
  });
  const tests = run.tests ?? [];
  const classification = [
    ['Contract results', run.status === 'executed' ? 'Experimentally observed' : 'Not established'],
    ['Build execution counts', run.status === 'executed' ? 'Experimentally observed (deterministic operation counts, debug mode)' : 'Not measured'],
    ['Frame, layout and paint cost', record.artifacts?.benchmark ? 'See the break-even section'
      : record.artifacts?.devtools?.evidence === 'benchmark-measured' ? 'Benchmark measured (imported profile frames)'
      : record.artifacts?.devtools ? 'Imported frames, not labelled as a profile build'
      : Object.values(record.traces ?? {}).some(byVariant => Object.values(byVariant).some(trace =>
        (trace.steps ?? []).some(step => (step.events ?? []).some(event => event.type === 'paint'))))
        ? 'Debug-mode paint operation counts (not profile-mode frame times)'
      : 'Not measured in this record'],
    ...Object.entries(analysis.graph.reduce((acc, edge) => {
      const key = edge.support === 'supported' ? `supported:${edge.evidence}` : edge.support;
      acc[key] = (acc[key] ?? 0) + 1;
      return acc;
    }, {})).map(([key, count]) => [`Graph relationships: ${supportLabels[key]}`, String(count)]),
  ];

  const devtools = record.artifacts?.devtools;
  if (devtools?.schema === 'what-if/devtools@1') {
    const profile = devtools.evidence === 'benchmark-measured';
    const us = value => value == null ? '—' : String(value);
    const frames = (devtools.frames ?? []).map(frame => h('tr', null,
      h('th', { scope: 'row' }, String(frame.number)),
      h('td', null, us(frame.uiUs)),
      h('td', null, us(frame.rasterUs)),
      h('td', null, us(frame.elapsedUs))));
    const startup = devtools.startup;
    const startupRows = startup ? [
      startup.timeToFirstFrameMicros != null ? [h('dt', null, 'Time to first frame'), h('dd', null, `${startup.timeToFirstFrameMicros} µs`)] : null,
      startup.timeToFirstFrameRasterizedMicros != null ? [h('dt', null, 'Time to first rasterized frame'), h('dd', null, `${startup.timeToFirstFrameRasterizedMicros} µs`)] : null,
      startup.timeToFrameworkInitMicros != null ? [h('dt', null, 'Time to framework init'), h('dd', null, `${startup.timeToFrameworkInitMicros} µs`)] : null,
    ].filter(Boolean) : [];
    const device = devtools.capture?.device;
    container.append(h('div', { class: 'card card-pad', style: { 'margin-bottom': '16px' } },
      h('p', { class: 'kicker' }, 'Runtime capture', h('span', { class: 'dot' }), profile ? 'Benchmark measured' : 'Experimentally observed'),
      h('h3', { style: { 'margin-top': '6px' } }, 'Imported Flutter timeline'),
      h('p', { class: 'small muted' }, `${devtools.capture.frames} named Frame events from ${devtools.capture.tool ?? 'DevTools'} · ${devtools.capture.mode}${device ? ` · ${device.name} (${device.platform})` : ''}. Missing UI or raster cells were not present in the trace.`),
      startupRows.length ? h('dl', { class: 'facts', style: { 'margin-top': '12px' } }, startupRows) : null,
      h('div', { class: 'matrix-wrap', style: { 'margin-top': '12px' } },
        h('table', { class: 'matrix' },
          h('thead', null, h('tr', null, h('th', null, 'Frame'), h('th', null, 'UI (µs)'), h('th', null, 'Raster (µs)'), h('th', null, 'Elapsed (µs)'))),
          h('tbody', null, frames))),
      h('ul', { class: 'bullets', style: { 'margin-top': '12px' } }, (devtools.notes ?? []).map(note => h('li', null, note)))));
  }

  container.append(h('div', { class: 'grid-2' },
    h('div', { class: 'card card-pad' },
      h('p', { class: 'label' }, 'Record'),
      h('dl', { class: 'facts', style: { 'margin-top': '10px' } },
        h('dt', null, 'Evidence id'), h('dd', { class: 'mono' }, record.id),
        h('dt', null, 'Status'), h('dd', null, run.status),
        h('dt', null, 'Captured'), h('dd', null, formatDate(run.capturedAt)),
        env.flutter ? [h('dt', null, 'Flutter'), h('dd', null, `${env.flutter.version} (${env.flutter.channel}) · framework ${env.flutter.revision?.slice(0, 10)} · engine ${env.flutter.engine?.slice(0, 10)}`)] : null,
        env.flutter ? [h('dt', null, 'Dart'), h('dd', null, env.flutter.dart)] : null,
        env.dart ? [h('dt', null, 'Dart'), h('dd', null, env.dart)] : null,
        env.packages && Object.keys(env.packages).length ? [h('dt', null, 'Packages'), h('dd', null, Object.entries(env.packages).map(([name, version]) => `${name} ${version}`).join(' · '))] : null,
        run.host ? [h('dt', null, 'Host'), h('dd', null, `${run.host.os} · ${run.host.cpu} × ${run.host.cpus} · Node ${run.host.node}`)] : null,
        run.isolation ? [h('dt', null, 'Isolation'), h('dd', null, `${run.isolation.strategy}; original files modified: ${run.isolation.originalModified ? 'yes' : 'no'}`)] : null,
        run.reason ? [h('dt', null, 'Reason'), h('dd', null, run.reason)] : null,
        h('dt', { class: 'depth-internals' }, 'Mode'), h('dd', { class: 'depth-internals' }, Object.values(record.traces ?? {})[0] ? Object.values(Object.values(record.traces)[0])[0].capture.mode : 'n/a'),
        h('dt', { class: 'depth-internals' }, 'Capture scope'), h('dd', { class: 'depth-internals' }, Object.values(record.traces ?? {})[0] ? Object.values(Object.values(record.traces)[0])[0].capture.scope : 'n/a')),
      h('p', { class: 'label', style: { 'margin-top': '18px' } }, 'Reproduce'),
      h('div', { style: { display: 'grid', 'grid-template-columns': 'minmax(0, 1fr)', gap: '6px', 'margin-top': '8px' } }, commands)),
    h('div', { class: 'card card-pad' },
      h('p', { class: 'label' }, 'Evidence classification'),
      h('dl', { class: 'facts', style: { 'margin-top': '10px' } }, classification.flatMap(([k, v]) => [h('dt', null, k), h('dd', null, v)])),
      tests.length ? [h('p', { class: 'label', style: { 'margin-top': '18px' } }, `Executable checks · ${tests.filter(t => t.result === 'success').length}/${tests.length} passed`),
        h('ul', { class: 'tests', style: { 'margin-top': '8px' } }, tests.map(test => h('li', null,
          h('span', { class: test.result === 'success' ? 'ok' : 'bad' }, icon(test.result === 'success' ? 'check' : 'cross', test.result)), h('span', null, test.name))))] : null)));

  const rerun = mountRerun(container, ctx, { id: 'evidence-rerun-command' });

  const markdown = decisionReport(record);
  const copyButton = h('button', { class: 'icon-button', 'aria-label': 'Copy architecture decision report', on: { click: () => copyText(markdown, copyButton) } }, icon('copy'));
  container.append(h('div', { class: 'card card-pad', style: { 'margin-top': '16px' } },
    h('p', { class: 'kicker' }, 'Architecture decision', h('span', { class: 'dot' }), analysis.conclusion.class),
    h('h3', { style: { 'margin-top': '6px' } }, outcomeLabels[analysis.conclusion.class] ?? analysis.conclusion.class),
    h('p', { style: { 'margin-top': '8px' } }, analysis.conclusion.text),
    h('p', { class: 'small muted' }, 'Copied from this record. It is not a licence to change the project; a patch still needs authorisation.'),
    h('div', { style: { display: 'flex', gap: '8px', 'margin-top': '12px' } },
      copyButton,
      h('button', { class: 'icon-button', 'aria-label': 'Download architecture decision report', on: { click: () => download(`${experiment.id}-decision.md`, markdown, 'text/markdown') } }, icon('download')))));

  container.append(h('div', { class: 'grid-2', style: { 'margin-top': '16px' } },
    h('div', { class: 'card card-pad' },
      h('p', { class: 'label' }, 'Known limitations'),
      h('ul', { class: 'bullets', style: { 'margin-top': '8px' } }, [...(experiment.limitations ?? []), ...experiment.variants.flatMap(v => (v.limitations ?? []).map(text => `${v.label}: ${text}`))].map(text => h('li', null, text))),
      h('p', { class: 'label', style: { 'margin-top': '18px' } }, 'References'),
      h('ul', { class: 'bullets', style: { 'margin-top': '8px' } }, (experiment.references ?? []).map(ref => h('li', null, link(ref.url, ref.title))))),
    h('div', { class: 'card card-pad depth-developer' },
      h('p', { class: 'label' }, 'Source hashes'),
      h('ul', { class: 'tests', style: { 'margin-top': '8px' } }, record.sources.map(file => h('li', null, h('span'), h('span', null, h('code', null, file.path), h('br'), h('span', { class: 'hash' }, file.sha256))))),
      run.commands?.length ? [h('p', { class: 'label depth-internals', style: { 'margin-top': '18px' } }, 'Commands executed'),
        h('ul', { class: 'tests depth-internals', style: { 'margin-top': '8px' } }, run.commands.map(c => h('li', null, h('span', { class: c.code === 0 ? 'ok' : 'bad' }, c.code === 0 ? '✓' : '✕'), h('span', { class: 'mono small' }, `${c.command} · exit ${c.code} · ${(c.durationMs / 1000).toFixed(1)} s`))))] : null)));
  return { update(keys) { rerun.update?.(keys); } };
}
