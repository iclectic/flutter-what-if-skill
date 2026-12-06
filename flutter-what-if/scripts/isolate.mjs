#!/usr/bin/env node
// Create an experiment workspace: a copy of the user's Flutter package with
// the What-If probe added as a dev dependency. Variants, workloads and tests
// are written in the workspace; the original package is only read.
import { realpathSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { fingerprint, isolatePackage } from '../experiment-engine/node/isolate.mjs';
import { describeProject } from './detect.mjs';

const probeDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'probe');
const usage = `Usage: node scripts/isolate.mjs --project DIR [--into DIR]

  --project DIR  The Flutter package to experiment on (read only)
  --into DIR     New, empty directory for the workspace (default: a temporary directory)`;

const options = () => parseArgs({ options: {
  project: { type: 'string' }, into: { type: 'string' }, help: { type: 'boolean', short: 'h' },
} });

/** Adds what_if_probe under dev_dependencies unless the package already has it. */
export function addProbe(pubspec, probePath = probeDir) {
  if (/^\s+what_if_probe:/m.test(pubspec)) return pubspec;
  const entry = `  what_if_probe:\n    path: ${JSON.stringify(probePath)}\n`;
  if (/^dev_dependencies:\s*$/m.test(pubspec)) return pubspec.replace(/^dev_dependencies:\s*\n/m, match => `${match}${entry}`);
  if (/^dev_dependencies:\s*\{\s*\}\s*$/m.test(pubspec)) return pubspec.replace(/^dev_dependencies:\s*\{\s*\}\s*$/m, `dev_dependencies:\n${entry.trimEnd()}`);
  return `${pubspec.replace(/\n*$/, '\n')}\ndev_dependencies:\n${entry}`;
}

export function createWorkspace(project, into) {
  const original = realpathSync(resolve(project));
  if (into) {
    const rel = relative(original, resolve(into));
    if (!rel.startsWith('..') && !rel.startsWith('/')) throw new Error('The workspace must be outside the original project.');
  }
  const before = fingerprint(original);
  const isolation = isolatePackage(original, { label: 'workspace', into });
  const pubspecPath = join(isolation.packageDir, 'pubspec.yaml');
  writeFileSync(pubspecPath, addProbe(readFileSync(pubspecPath, 'utf8')));
  const info = describeProject(original);
  const manifest = {
    schema: 'what-if/workspace@1',
    original,
    workspace: isolation.packageDir,
    createdAt: new Date().toISOString(),
    originalFingerprint: before,
    skippedLinks: isolation.skippedLinks,
    uncommittedChangesCopied: info.git?.uncommittedChanges ?? null,
    note: 'Experiments run against this copy. The original package is never modified by the skill.',
  };
  writeFileSync(join(isolation.packageDir, '.what-if-workspace.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  if (fingerprint(original) !== before) throw new Error('The original package changed while it was being copied. Nothing was modified by this script; copy again when it is stable.');
  return manifest;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { values } = options();
  try {
    if (values.help || !values.project) console.log(usage);
    else if (!existsSync(join(values.project, 'pubspec.yaml'))) throw new Error(`${values.project} has no pubspec.yaml.`);
    else console.log(JSON.stringify(createWorkspace(values.project, values.into), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
