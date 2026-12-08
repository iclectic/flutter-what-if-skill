#!/usr/bin/env node
// Attach an imported Chrome-format timeline to an evidence record.
// Traces, tests and analysis are never changed. Frame times stay labelled
// by the --profile flag the caller passes; missing UI/raster stay null.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { importTimeline, importStartupInfo } from './import-timeline.mjs';

const usage = `Usage: node scripts/attach-timeline.mjs --evidence FILE --in FILE [--startup FILE] [--out FILE] [--write] [--replace] [--profile|--debug]

Attaches artifacts.devtools from a Chrome-format timeline. Does not recompute
outcomes or invent timings.`;

export function attachTimeline(record, snapshot, { replace = false, profile = false, startup = null } = {}) {
  if (!record || typeof record !== 'object' || record.schema !== 'what-if/evidence@1') {
    throw new Error('Expected a what-if/evidence@1 record.');
  }
  if (record.artifacts?.devtools && !replace) {
    throw new Error('This record already has artifacts.devtools. Pass --replace to overwrite the attached snapshot only.');
  }
  const artefact = importTimeline(snapshot, { profile });
  if (startup) {
    artefact.startup = importStartupInfo(startup);
    artefact.notes.push('Flutter start_up_info.json fields were copied as process startup summaries. They are not per-frame UI or raster splits.');
  }
  return {
    ...record,
    artifacts: { ...(record.artifacts ?? {}), devtools: artefact },
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: {
    evidence: { type: 'string' }, in: { type: 'string' }, startup: { type: 'string' }, out: { type: 'string' },
    write: { type: 'boolean' }, replace: { type: 'boolean' }, profile: { type: 'boolean' }, debug: { type: 'boolean' },
    help: { type: 'boolean', short: 'h' },
  } });
  if (values.help || !values.evidence || !values.in) {
    console.log(usage);
    process.exit(values.help ? 0 : 2);
  }
  try {
    const record = JSON.parse(readFileSync(values.evidence, 'utf8'));
    const snapshot = JSON.parse(readFileSync(values.in, 'utf8'));
    const startup = values.startup ? JSON.parse(readFileSync(values.startup, 'utf8')) : null;
    const attached = attachTimeline(record, snapshot, {
      replace: values.replace,
      profile: values.profile === true && values.debug !== true,
      startup,
    });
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
