#!/usr/bin/env node
// Validate experiment definitions and evidence records. For evidence, also
// check source hashes, that non-executed records carry no observations, and
// that the stored analysis is what the current engine derives from the traces.
import { readFile } from 'node:fs/promises';
import { analyse } from '../experiment-engine/analyse.mjs';
import { validateExperimentReferences, validateSchema } from '../experiment-engine/schema.mjs';
import { experimentSchema, sha256 } from '../experiment-engine/node/evidence.mjs';
import { checkRecord } from './report.mjs';

const usage = `Usage: node scripts/validate.mjs FILE... [--strict]

Each FILE is an experiment (what-if/experiment@1) or an evidence record
(what-if/evidence@1). --strict turns warnings into failures.`;

export function validateExperiment(experiment) {
  const errors = validateSchema(experimentSchema, experiment);
  if (!errors.length) errors.push(...validateExperimentReferences(experiment));
  return { errors, warnings: experimentWarnings(experiment) };
}

function experimentWarnings(experiment) {
  const warnings = [];
  if (!experiment.contracts?.some(contract => contract.essential)) warnings.push('No essential contract: no variant can be shown to preserve behaviour.');
  for (const variant of experiment.variants ?? []) {
    if (variant.id !== experiment.baseline && (variant.variables ?? 1) > 1 && !variant.attribution) {
      warnings.push(`Variant ${variant.id} changes ${variant.variables} variables without an attribution note; its effect cannot be attributed to one change.`);
    }
  }
  if (!experiment.hypothesis?.falsification?.length) warnings.push('The hypothesis has no falsification criteria.');
  return warnings;
}

export async function validateEvidence(record) {
  const errors = [];
  const warnings = [];
  try {
    await checkRecord(record);
  } catch (error) {
    return { errors: [error.message], warnings };
  }
  for (const source of record.sources) {
    if (sha256(source.content) !== source.sha256) errors.push(`Source ${source.path} does not match its recorded SHA-256.`);
  }
  const traceCount = Object.values(record.traces ?? {}).reduce((sum, byVariant) => sum + Object.keys(byVariant).length, 0);
  if (record.run.status === 'not-executed' && (traceCount || record.artifacts?.benchmark || (record.run.tests ?? []).length)) {
    errors.push('The record says it was not executed but carries traces, tests or measurements.');
  }
  if (record.run.status === 'executed' && !traceCount) errors.push('The record says it was executed but has no traces.');
  const benchmark = record.artifacts?.benchmark;
  if (benchmark && !benchmark.method) errors.push('Benchmark results lack a method description.');
  const extra = benchmark?.comparisons ? { comparisons: benchmark.comparisons } : {};
  const derived = analyse(record.experiment, record.traces ?? {}, record.run.tests ?? [], extra);
  for (const [id, outcome] of Object.entries(derived.outcomes)) {
    const stored = record.analysis.outcomes?.[id]?.class;
    if (stored !== outcome.class) {
      warnings.push(`Stored outcome for ${id} is ${stored ?? 'missing'}, but the current engine derives ${outcome.class}. Run scripts/analyse.mjs --write.`);
    }
  }
  if (record.run.isolation?.originalModified) warnings.push('The run reports that the original package changed during the experiment.');
  return { errors, warnings };
}

async function main() {
  const args = process.argv.slice(2);
  const strict = args.includes('--strict');
  const files = args.filter(arg => !arg.startsWith('--'));
  if (!files.length || args.includes('--help')) { console.log(usage); return; }
  let failed = false;
  for (const file of files) {
    let result;
    try {
      const json = JSON.parse(await readFile(file, 'utf8'));
      if (json?.schema === 'what-if/evidence@1') result = await validateEvidence(json);
      else if (json?.schema === 'what-if/experiment@1') result = validateExperiment(json);
      else result = { errors: [`Unknown schema ${JSON.stringify(json?.schema)}.`], warnings: [] };
    } catch (error) {
      result = { errors: [error.message], warnings: [] };
    }
    const bad = result.errors.length || (strict && result.warnings.length);
    failed ||= bad;
    console.log(`${bad ? 'FAIL' : 'ok  '} ${file}`);
    for (const error of result.errors) console.log(`     error: ${error}`);
    for (const warning of result.warnings) console.log(`     warning: ${warning}`);
  }
  if (failed) process.exitCode = 1;
}

if (import.meta.url === `file://${process.argv[1]}`) main();
