#!/usr/bin/env node
// Renders one or more evidence records into a single offline HTML laboratory.
// The output has no network dependencies: modules are inlined as data: URLs
// behind an import map and the evidence is embedded as inert JSON.

import { readFile, readdir, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateSchema, validateExperimentReferences } from '../experiment-engine/schema.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const reportDir = join(root, 'assets', 'report');
const engineDir = join(root, 'experiment-engine');
export const recordedDir = join(root, 'assets', 'recorded');

const reportModules = ['ui', 'app', 'hero', 'hypothesis', 'replay', 'contracts-view', 'measures', 'graph', 'tradeoffs', 'source', 'counterexample', 'property-search', 'breakeven', 'rerun-view', 'evidence-view'];
const engineModules = { outcome: 'outcome', contracts: 'contracts', pareto: 'pareto', diff: 'diff', traces: 'traces', decision: 'decision', rerun: 'rerun' };
const maxRecordBytes = 25 * 1024 * 1024;

const usage = `Usage: node scripts/report.mjs (--evidence FILE ... | --lab ID ... | --recorded) [--out FILE] [--depth beginner|developer|internals]

  --evidence FILE  Evidence record written by scripts/run.mjs (repeatable)
  --lab ID         Use the recorded evidence shipped with the skill (repeatable)
  --recorded       Include every recorded lab
  --out FILE       Output HTML (default: what-if-report.html)
  --depth LEVEL    Initial explanation depth (default: developer)`;

/** Escapes JSON so it cannot terminate the surrounding script element. */
export function embedJson(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

const escapeText = text => String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const dataUrl = (source, type) => `data:${type};base64,${Buffer.from(source).toString('base64')}`;

async function loadSchemas() {
  const read = name => readFile(join(root, 'assets', 'schemas', name), 'utf8').then(JSON.parse);
  return { experiment: await read('experiment.schema.json'), trace: await read('trace.schema.json') };
}

/** Structural checks on a record before it is embedded. Throws with every problem found. */
export async function checkRecord(record, schemas) {
  schemas ??= await loadSchemas();
  const problems = [];
  if (!record || typeof record !== 'object' || Array.isArray(record)) throw new Error('Evidence must be a JSON object.');
  if (record.schema !== 'what-if/evidence@1') problems.push(`unsupported evidence schema ${JSON.stringify(record.schema)}`);
  if (typeof record.id !== 'string' || !/^[a-z0-9][a-z0-9-]*--[0-9TZ:.-]+$/i.test(record.id)) problems.push('id is missing or malformed');
  problems.push(...validateSchema(schemas.experiment, record.experiment).map(p => `experiment${p}`));
  if (!problems.length) problems.push(...validateExperimentReferences(record.experiment).map(p => `experiment: ${p}`));
  for (const [workload, byVariant] of Object.entries(record.traces ?? {})) {
    for (const [variant, trace] of Object.entries(byVariant)) {
      problems.push(...validateSchema(schemas.trace, trace).map(p => `traces.${workload}.${variant}${p}`));
    }
  }
  if (!record.run || typeof record.run.status !== 'string') problems.push('run.status is missing');
  if (!record.analysis || typeof record.analysis !== 'object') problems.push('analysis is missing');
  if (!Array.isArray(record.sources) || record.sources.some(s => typeof s?.path !== 'string' || typeof s?.content !== 'string' || typeof s?.sha256 !== 'string')) problems.push('sources must be a list of {path, content, sha256}');
  if (problems.length) throw new Error(`Invalid evidence record:\n  - ${problems.slice(0, 20).join('\n  - ')}`);
  return record;
}

export async function readRecord(path) {
  const text = await readFile(path, 'utf8');
  if (Buffer.byteLength(text) > maxRecordBytes) throw new Error(`${path} exceeds the ${maxRecordBytes / 1024 / 1024} MB limit.`);
  return JSON.parse(text);
}

export async function listRecorded() {
  try {
    return (await readdir(recordedDir)).filter(name => name.endsWith('.json')).map(name => name.slice(0, -5)).sort();
  } catch { return []; }
}

export async function renderReport(records, { depth = 'developer' } = {}) {
  if (!records.length) throw new Error('No evidence records to render.');
  if (!['beginner', 'developer', 'internals'].includes(depth)) throw new Error(`Unknown depth ${depth}.`);
  const schemas = await loadSchemas();
  for (const record of records) await checkRecord(record, schemas);
  records = [...records].sort((a, b) => (a.experiment.laboratory ?? 99) - (b.experiment.laboratory ?? 99));

  const imports = {};
  for (const name of reportModules) imports[`#${name}`] = dataUrl(await readFile(join(reportDir, `${name}.mjs`), 'utf8'), 'text/javascript');
  for (const [specifier, file] of Object.entries(engineModules)) {
    const source = (await readFile(join(engineDir, `${file}.mjs`), 'utf8'))
      .replace(/from '\.\/([a-z-]+)\.mjs'/g, (_, name) => {
        if (!Object.values(engineModules).includes(name)) throw new Error(`Engine module ${file} imports ${name}, which is not bundled.`);
        return `from '#${Object.keys(engineModules).find(key => engineModules[key] === name)}'`;
      });
    imports[`#${specifier}`] = dataUrl(source, 'text/javascript');
  }
  const font = (await readFile(join(reportDir, 'fonts', 'source-serif-4-latin-wght-normal.woff2'))).toString('base64');
  const styles = (await readFile(join(reportDir, 'style.css'), 'utf8'))
    .replace('/* FONT_SERIF */', `src: url(data:font/woff2;base64,${font}) format('woff2');`);
  const template = await readFile(join(reportDir, 'index.html'), 'utf8');
  const title = records.length === 1 ? `${records[0].experiment.title} · Flutter What-If` : 'Flutter What-If laboratory';
  const data = `<script type="application/json" id="what-if-data">${embedJson({ records, depth })}</script>`;
  const modules = `<script type="importmap">${embedJson({ imports })}</script>\n<script type="module">import '#app';</script>`;
  return template
    .replace('/* TITLE */', () => escapeText(title))
    .replace('/* STYLES */', () => styles.replace(/<\/style/gi, '<\\/style'))
    .replace('<!-- DATA -->', () => data)
    .replace('<!-- MODULES -->', () => modules);
}

function parseArgs(argv) {
  const options = { evidence: [], labs: [], recorded: false, out: 'what-if-report.html', depth: 'developer' };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const value = () => { if (i + 1 >= argv.length) throw new Error(`${arg} needs a value.`); return argv[++i]; };
    if (arg === '--evidence') options.evidence.push(value());
    else if (arg === '--lab') options.labs.push(value());
    else if (arg === '--recorded') options.recorded = true;
    else if (arg === '--out') options.out = value();
    else if (arg === '--depth') options.depth = value();
    else if (arg === '--help' || arg === '-h') options.help = true;
    else throw new Error(`Unknown argument ${arg}.\n\n${usage}`);
  }
  return options;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) { console.log(usage); return; }
  const recorded = await listRecorded();
  const labs = options.recorded ? recorded : options.labs;
  for (const lab of labs) if (!recorded.includes(lab)) throw new Error(`No recorded evidence for ${lab}. Available: ${recorded.join(', ') || 'none'}.`);
  const paths = [...labs.map(lab => join(recordedDir, `${lab}.json`)), ...options.evidence];
  if (!paths.length) throw new Error(usage);
  const records = [];
  for (const path of paths) records.push(await readRecord(path));
  const html = await renderReport(records, { depth: options.depth });
  await mkdir(dirname(resolve(options.out)), { recursive: true });
  await writeFile(options.out, html);
  console.log(`Wrote ${options.out} (${(Buffer.byteLength(html) / 1024).toFixed(0)} KB, ${records.length} record${records.length === 1 ? '' : 's'}).`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error.message); process.exit(1); });
}
