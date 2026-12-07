#!/usr/bin/env node
// Write an architecture decision report from an evidence record. The document
// copies the engine's conclusion; it never invents numbers or a decision.
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { decisionDocument } from '../experiment-engine/decision.mjs';
import { checkRecord, listRecorded, readRecord, recordedDir } from './report.mjs';

const usage = `Usage:
  node scripts/decision-report.mjs --evidence FILE [--out FILE]
  node scripts/decision-report.mjs --lab ID [--out FILE]

Writes a markdown architecture decision report. Without --out, prints to stdout.`;

export async function writeDecisionReport({ evidence, lab, out }) {
  if (!evidence && !lab) throw new Error(usage);
  const path = evidence
    ? resolve(evidence)
    : join(recordedDir, `${lab}.json`);
  const record = await checkRecord(await readRecord(path));
  const document = decisionDocument(record);
  if (out) {
    writeFileSync(out, document.markdown);
    return { ...document, out: resolve(out) };
  }
  return document;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: {
    evidence: { type: 'string' }, lab: { type: 'string' }, out: { type: 'string' }, help: { type: 'boolean', short: 'h' },
  } });
  if (values.help) {
    console.log(usage);
    const ids = await listRecorded();
    if (ids.length) console.log(`Recorded labs: ${ids.join(', ')}`);
  } else {
    writeDecisionReport(values).then(document => {
      if (values.out) console.log(`${values.out}: ${document.status} · ${document.conclusion}`);
      else process.stdout.write(document.markdown);
    }).catch(error => { console.error(error.message); process.exit(1); });
  }
}

