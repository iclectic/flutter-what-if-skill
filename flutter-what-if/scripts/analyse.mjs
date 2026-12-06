#!/usr/bin/env node
// Recomputes the derived analysis of an evidence record with the current
// engine. Traces, test results and artefacts are never changed: only the
// `analysis` field, which is a pure function of them, is rewritten.

import { readFile, writeFile } from 'node:fs/promises';
import { analyse } from '../experiment-engine/analyse.mjs';
import { checkRecord } from './report.mjs';

const usage = 'Usage: node scripts/analyse.mjs FILE [--write | --out FILE]';

async function main() {
  const args = process.argv.slice(2);
  const file = args.find(arg => !arg.startsWith('--'));
  if (!file || args.includes('--help')) throw new Error(usage);
  const outIndex = args.indexOf('--out');
  const out = args.includes('--write') ? file : outIndex >= 0 ? args[outIndex + 1] : null;
  const record = await checkRecord(JSON.parse(await readFile(file, 'utf8')));
  const extra = record.artifacts?.benchmark?.comparisons ? { comparisons: record.artifacts.benchmark.comparisons } : {};
  const analysis = analyse(record.experiment, record.traces ?? {}, record.run.tests ?? [], extra);
  for (const [id, outcome] of Object.entries(analysis.outcomes)) console.log(`${id}: ${outcome.class}`);
  console.log(`Conclusion: ${analysis.conclusion.text}`);
  if (out) {
    await writeFile(out, JSON.stringify({ ...record, analysis }, null, 1));
    console.log(`Wrote ${out}`);
  }
}

main().catch(error => { console.error(error.message); process.exit(1); });
