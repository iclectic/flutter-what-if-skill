#!/usr/bin/env node
// Build the static gallery published to GitHub Pages: an index of the
// recorded laboratories, one report per laboratory, and a combined report.
// Everything shown comes from the recorded evidence files; nothing is
// re-run or invented here.
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { outcomeLabels } from '../experiment-engine/outcome.mjs';
import { listRecorded, readRecord, recordedDir, renderReport } from './report.mjs';

const usage = 'Usage: node scripts/gallery.mjs [--out DIR] [--repository URL]   (default: site)';
const defaultRepository = 'https://github.com/iclectic/flutter-what-if-engine-skill';

export const escapeHtml = text => String(text ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const tone = cls => ({
  'verified-improvement': 'pass', 'improvement-with-tradeoffs': 'pass', 'partial-improvement': 'warn',
  'behavioural-regression': 'fail', 'performance-regression': 'fail', 'no-meaningful-improvement': 'na',
  inconclusive: 'na', reference: 'ref',
})[cls] ?? 'na';

function card(record) {
  const { experiment, analysis, run } = record;
  const outcomes = experiment.variants.map(variant => {
    const cls = analysis.outcomes[variant.id]?.class ?? 'inconclusive';
    const label = cls === 'reference' ? 'Original' : outcomeLabels[cls] ?? cls;
    return `<li><span class="dot ${tone(cls)}" aria-hidden="true"></span><span class="variant">${escapeHtml(variant.label)}</span><span class="outcome">${escapeHtml(label)}</span></li>`;
  }).join('');
  const flutter = run.environment?.flutter?.version;
  const captured = run.capturedAt ? new Date(run.capturedAt).toISOString().slice(0, 10) : null;
  const status = run.status === 'executed' ? 'Executed' : run.status === 'not-executed' ? 'Not executed' : escapeHtml(run.status);
  return `<article class="card">
  <p class="eyebrow">Laboratory ${escapeHtml(experiment.laboratory ?? '')}</p>
  <h2><a href="labs/${escapeHtml(experiment.id)}.html">${escapeHtml(experiment.title.replace(/ What-If$/, ''))}</a></h2>
  <p class="question">${escapeHtml(experiment.question)}</p>
  <ul class="outcomes">${outcomes}</ul>
  <p class="conclusion">${escapeHtml(analysis.conclusion?.text ?? '')}</p>
  <p class="meta">${status}${flutter ? ` · Flutter ${escapeHtml(flutter)}` : ''}${captured ? ` · recorded ${escapeHtml(captured)}` : ''}</p>
</article>`;
}

export function galleryIndex(records, { repository = defaultRepository } = {}) {
  if (!/^https:\/\/[^\s"'<>]+$/.test(repository)) throw new Error('The repository URL must be an https URL.');
  return `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
<meta name="color-scheme" content="light dark">
<title>Flutter What-If · recorded laboratories</title>
<style>
:root { --paper:#f6f5f1; --surface:#fff; --ink:#15171c; --muted:#636a76; --rule:#e2e0d8; --accent:#2440c4; --pass:#1b7348; --fail:#b9292b; --warn:#925400; --na:#7b818b; --ref:#4a5466; }
@media (prefers-color-scheme: dark) { :root { --paper:#0d0f13; --surface:#14171d; --ink:#e9eaee; --muted:#929aa6; --rule:#262b34; --accent:#a9b9ff; --pass:#63d39f; --fail:#ff8f86; --warn:#f1b65c; --na:#8f96a1; --ref:#a2abbc; } }
* { box-sizing: border-box; }
body { margin: 0; background: var(--paper); color: var(--ink); font: 15px/1.55 "Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif; }
main { max-width: 1180px; margin: 0 auto; padding: 56px 24px 72px; }
header { max-width: 760px; margin-bottom: 36px; }
h1 { font: 600 clamp(30px, 5vw, 44px)/1.1 Charter, Georgia, serif; letter-spacing: -.01em; margin: 6px 0 14px; }
.lede { color: var(--muted); font-size: 17px; margin: 0 0 18px; }
a { color: var(--accent); text-underline-offset: 3px; }
a:focus-visible { outline: 2.5px solid var(--accent); outline-offset: 2px; border-radius: 3px; }
.eyebrow { font: 600 12px/1.2 ui-monospace, Consolas, monospace; letter-spacing: .06em; text-transform: uppercase; color: var(--muted); margin: 0; }
.actions { display: flex; flex-wrap: wrap; gap: 10px 22px; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(330px, 1fr)); gap: 18px; }
.card { background: var(--surface); border: 1px solid var(--rule); border-radius: 12px; padding: 22px; display: flex; flex-direction: column; gap: 10px; }
.card h2 { font: 600 21px/1.25 Charter, Georgia, serif; margin: 0; }
.card h2 a { color: var(--ink); text-decoration: none; }
.card h2 a:hover { text-decoration: underline; }
.question { margin: 0; font-style: italic; }
.outcomes { list-style: none; margin: 4px 0; padding: 0; display: grid; gap: 4px; font-size: 13.5px; }
.outcomes li { display: grid; grid-template-columns: 10px minmax(0, 1fr) minmax(0, 1fr); gap: 8px; align-items: center; }
.dot { width: 9px; height: 9px; border-radius: 50%; background: var(--na); }
.dot.pass { background: var(--pass); } .dot.fail { background: var(--fail); } .dot.warn { background: var(--warn); } .dot.ref { background: var(--ref); }
.outcome { color: var(--muted); text-align: right; }
.conclusion { margin: 0; color: var(--muted); font-size: 14px; flex: 1; }
.meta { margin: 0; font: 12px/1.4 ui-monospace, Consolas, monospace; color: var(--muted); border-top: 1px solid var(--rule); padding-top: 10px; }
footer { margin-top: 40px; color: var(--muted); font-size: 13.5px; max-width: 760px; }
.use { margin-top: 48px; display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 18px 36px; }
.use h2 { font: 600 24px/1.2 Charter, Georgia, serif; margin: 0 0 8px; grid-column: 1 / -1; }
.use h3 { font-size: 15px; margin: 0 0 8px; }
.use p, .use ul { margin: 0 0 10px; color: var(--muted); }
.use ul { padding-left: 18px; }
code { font: 13px/1.5 ui-monospace, Consolas, monospace; overflow-wrap: anywhere; }
pre { margin: 0 0 10px; background: var(--surface); border: 1px solid var(--rule); border-radius: 8px; padding: 12px 14px; overflow-x: auto; font: 13px/1.5 ui-monospace, Consolas, monospace; }
</style>
</head>
<body>
<main>
<header>
  <p class="eyebrow">Flutter What-If Engine</p>
  <h1>Experiment before you refactor</h1>
  <p class="lede">Each laboratory compares an original Flutter implementation with alternatives that change one variable at a time, checks behavioural contracts, and reports what was observed. These reports were generated from recorded runs; the evidence and the commands to reproduce it are inside each one.</p>
  <p class="actions"><a href="laboratory.html">Open all laboratories in one report</a><a href="#use-title">Install and use</a><a href="${escapeHtml(repository)}">Source code</a></p>
</header>
<section class="grid" aria-label="Laboratories">
${records.map(card).join('\n')}
</section>
<section class="use" aria-labelledby="use-title">
  <h2 id="use-title">Use it on your own code</h2>
  <div>
    <h3>Install the skill</h3>
    <p>Clone the repository, build a clean copy of the skill and place it where your agent looks for skills. Running experiments needs the Flutter SDK; the scripts need Node.js 22 or later.</p>
<pre><code>node tools/package.mjs</code></pre>
    <p>Then copy <code>dist/flutter-what-if</code> into <code>~/.cursor/skills</code> for Cursor, <code>~/.agents/skills</code> for Codex and Grok Build, or <code>~/.claude/skills</code> for Claude Code.</p>
    <p><a href="${escapeHtml(repository)}#install-the-skill">Full installation, update and removal instructions</a></p>
  </div>
  <div>
    <h3>Ask a what-if question</h3>
    <ul>
      <li>“What would happen if I moved this state into the widget that displays it? Experiment before changing anything.”</li>
      <li>“Is it safe to replace this firstWhere with a map lookup? Look for a counterexample.”</li>
      <li>“At what list size does indexing these products start to pay off?”</li>
    </ul>
    <p>The agent works in a copy of your project, asks before running your code, and proposes changes as a patch for you to apply.</p>
  </div>
  <div>
    <h3>Get involved</h3>
    <ul>
      <li><a href="${escapeHtml(repository)}">Source code</a> (MIT)</li>
      <li><a href="${escapeHtml(repository)}/blob/main/CONTRIBUTING.md">Contribution guide</a></li>
      <li><a href="${escapeHtml(repository)}/issues">Report an issue</a></li>
    </ul>
  </div>
</section>
<footer><p>Results describe the recorded environment only. A verdict such as “the original remains preferable” is a statement about the tested workloads, not a general rule.</p></footer>
</main>
</body>
</html>
`;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help')) return console.log(usage);
  const outIndex = args.indexOf('--out');
  const out = resolve(outIndex >= 0 ? args[outIndex + 1] : 'site');
  const repositoryIndex = args.indexOf('--repository');
  const repository = repositoryIndex >= 0 ? args[repositoryIndex + 1] : defaultRepository;
  const ids = await listRecorded();
  if (!ids.length) throw new Error('No recorded evidence to publish.');
  const records = [];
  for (const id of ids) records.push(await readRecord(join(recordedDir, `${id}.json`)));
  records.sort((a, b) => (a.experiment.laboratory ?? 99) - (b.experiment.laboratory ?? 99));
  await rm(out, { recursive: true, force: true });
  await mkdir(join(out, 'labs'), { recursive: true });
  for (const record of records) await writeFile(join(out, 'labs', `${record.experiment.id}.html`), await renderReport([record]));
  await writeFile(join(out, 'laboratory.html'), await renderReport(records));
  await writeFile(join(out, 'index.html'), galleryIndex(records, { repository }));
  await writeFile(join(out, '.nojekyll'), '');
  console.log(`Wrote ${records.length + 2} pages to ${out}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch(error => { console.error(error.message); process.exit(1); });
