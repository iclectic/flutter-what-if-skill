import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { analyse } from '../analyse.mjs';
import { validateExperimentReferences, validateSchema } from '../schema.mjs';

const schemaRoot = new URL('../../assets/schemas/', import.meta.url);
const loadSchema = name => JSON.parse(readFileSync(new URL(name, schemaRoot), 'utf8'));
export const experimentSchema = loadSchema('experiment.schema.json');
export const traceSchema = loadSchema('trace.schema.json');

export const sha256 = text => createHash('sha256').update(text).digest('hex');

export function loadExperiment(path) {
  const experiment = JSON.parse(readFileSync(path, 'utf8'));
  const errors = [...validateSchema(experimentSchema, experiment)];
  if (!errors.length) errors.push(...validateExperimentReferences(experiment));
  if (errors.length) throw new Error(`Invalid experiment ${path}:\n  ${errors.join('\n  ')}`);
  return experiment;
}

/** Every Dart file in the directories that hold the variants, plus the test. */
export function collectSources(experiment, packageDir) {
  const directories = new Set(experiment.variants.flatMap(variant => variant.files.map(file => dirname(file))));
  const files = new Set(experiment.variants.flatMap(variant => variant.files));
  for (const directory of directories) {
    const absolute = join(packageDir, directory);
    if (!existsSync(absolute)) continue;
    for (const name of readdirSync(absolute).sort()) if (name.endsWith('.dart')) files.add(join(directory, name));
  }
  if (experiment.test) files.add(experiment.test);
  const root = realpathSync(packageDir);
  const inside = file => {
    const real = realpathSync(join(packageDir, file));
    return real.startsWith(`${root}/`);
  };
  return [...files].filter(file => existsSync(join(packageDir, file)) && inside(file)).map(file => {
    const content = readFileSync(join(packageDir, file), 'utf8');
    return { path: file, sha256: sha256(content), content };
  });
}

/** Load traces and other artefacts written by the probe under WHAT_IF_OUT. */
export function collectArtifacts(outDir, experimentId) {
  const directory = join(outDir, experimentId);
  const traces = {};
  const artifacts = {};
  const problems = [];
  if (!existsSync(directory)) return { traces, artifacts, problems: ['The test run produced no artefacts.'] };
  for (const name of readdirSync(directory).sort()) {
    if (!name.endsWith('.json')) continue;
    let json;
    try { json = JSON.parse(readFileSync(join(directory, name), 'utf8')); } catch (error) {
      problems.push(`${name}: ${error.message}`);
      continue;
    }
    if (name.startsWith('trace--')) {
      const errors = validateSchema(traceSchema, json);
      if (errors.length) { problems.push(`${name}: ${errors.slice(0, 3).join('; ')}`); continue; }
      if (json.experiment !== experimentId) { problems.push(`${name}: belongs to ${json.experiment}`); continue; }
      (traces[json.workload] ??= {})[json.variant] = json;
    } else {
      artifacts[name.replace(/\.json$/, '')] = json;
    }
  }
  return { traces, artifacts, problems };
}

export function assembleEvidence({ experiment, run, traces = {}, artifacts = {}, sources = [], extra = {} }) {
  return {
    schema: 'what-if/evidence@1',
    id: `${experiment.id}--${run.capturedAt.replace(/[:.]/g, '-')}`,
    experiment,
    run,
    traces,
    artifacts,
    sources,
    analysis: analyse(experiment, traces, run.tests ?? [], extra),
  };
}

export const relativeTo = (from, path) => relative(from, path) || '.';
