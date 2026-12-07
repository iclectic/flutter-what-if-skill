#!/usr/bin/env node
// Attach an imported DevTools Performance snapshot to an evidence record.
// Traces, tests and analysis are never changed. Frame times stay labelled
// by the snapshot's own profile-build flag.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { importDevTools } from './import-devtools.mjs';

const usage = `Usage: node scripts/attach-devtools.mjs --evidence FILE --in SNAPSHOT [--out FILE] [--write] [--replace]

Attaches artifacts.devtools. Does not recompute outcomes or invent timings.`;

export function attachDevTools(record, snapshot, { replace = false } = {}) {
  if (!record || typeof record !== 'object' || record.schema !== 'what-if/evidence@1') {
    throw new Error('Expected a what-if/evidence@1 record.');
  }
  if (record.artifacts?.devtools && !replace) {
    throw new Error('This record already has artifacts.devtools. Pass --replace to overwrite the attached snapshot only.');
  }
  const artefact = importDevTools(snapshot);
  return {
    ...record,
    artifacts: { ...(record.artifacts ?? {}), devtools: artefact },
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: {
    evidence: { type: 'string' }, in: { type: 'string' }, out: { type: 'string' },
    write: { type: 'boolean' }, replace: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
  } });
  if (values.help || !values.evidence || !values.in) {
    console.log(usage);
    process.exit(values.help ? 0 : 2);
  }
  try {
    const record = JSON.parse(readFileSync(values.evidence, 'utf8'));
    const snapshot = JSON.parse(readFileSync(values.in, 'utf8'));
    const attached = attachDevTools(record, snapshot, { replace: values.replace });
    const out = values.write ? values.evidence : values.out;
    if (!out) throw new Error('Pass --out FILE or --write to save the attached record.');
    writeFileSync(out, JSON.stringify(attached, null, 1));
    const capture = attached.artifacts.devtools;
    console.log(`${out}: ${capture.frames.length} frames, ${capture.evidence}, ${capture.capture.mode}`);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
