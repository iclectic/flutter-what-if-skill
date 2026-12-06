#!/usr/bin/env node
// Turn a chosen variant into a unified diff against the user's original file.
// The patch is written outside the project and never applied here: applying
// it changes the user's code and needs their explicit authorisation.
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { spawnSync } from 'node:child_process';
import { unifiedDiff } from '../experiment-engine/diff.mjs';

const usage = `Usage: node scripts/patch.mjs --project DIR --file PATH --candidate FILE --out PATCH

  --project DIR     The original project (read only)
  --file PATH       The file to change, relative to the project
  --candidate FILE  The variant's version of that file (in the workspace)
  --out PATCH       Where to write the patch (outside the project)`;

const options = () => parseArgs({ options: {
  project: { type: 'string' }, file: { type: 'string' }, candidate: { type: 'string' }, out: { type: 'string' },
  help: { type: 'boolean', short: 'h' },
} });

const inside = (path, dir) => { const rel = relative(dir, path); return rel === '' || (!rel.startsWith('..') && !rel.startsWith('/')); };

export function proposePatch({ project, file, candidate, out }) {
  if (!project || !file || !candidate || !out) throw new Error(usage);
  const root = realpathSync(resolve(project));
  const target = resolve(root, file);
  if (!inside(target, root) || !existsSync(target)) throw new Error(`${file} is not a file inside the project.`);
  if (inside(resolve(out), root)) throw new Error('Write the patch outside the project; the project stays untouched until the user approves.');
  const path = relative(root, realpathSync(target));
  const patch = unifiedDiff(readFileSync(target, 'utf8'), readFileSync(candidate, 'utf8'), `a/${path}`, `b/${path}`);
  writeFileSync(out, patch);
  const status = spawnSync('git', ['-C', root, 'status', '--porcelain', '--', path], { encoding: 'utf8' });
  return {
    patch: resolve(out),
    file: path,
    uncommittedChanges: status.status === 0 ? status.stdout.trim().length > 0 : null,
    apply: `git -C ${JSON.stringify(root)} apply --check ${JSON.stringify(resolve(out))} && git -C ${JSON.stringify(root)} apply ${JSON.stringify(resolve(out))}`,
    note: 'Not applied. Show the patch and the evidence to the user and apply it only with their explicit authorisation.',
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { values } = options();
  try {
    if (values.help) console.log(usage);
    else console.log(JSON.stringify(proposePatch(values), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
