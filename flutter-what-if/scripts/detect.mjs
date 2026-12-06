#!/usr/bin/env node
// Report what this machine can do, and optionally what a project looks like,
// so the agent can pick an experiment mode. Installs nothing, starts no
// devices unless asked, and never writes to the project.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { detectCapabilities } from '../experiment-engine/node/environment.mjs';

const usage = `Usage: node scripts/detect.mjs [--project DIR] [--devices]

  --project DIR  Also describe a Flutter project: pubspec, state packages, git state
  --devices      Also list connected devices (runs \`flutter devices\`, may be slow)`;

const options = () => parseArgs({ options: {
  project: { type: 'string' }, devices: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
} });

const statePackages = ['provider', 'flutter_riverpod', 'riverpod', 'hooks_riverpod', 'flutter_bloc', 'bloc', 'get', 'mobx', 'signals'];

export function describeProject(dir) {
  const root = resolve(dir);
  if (!existsSync(root) || !statSync(root).isDirectory()) throw new Error(`${dir} is not a directory.`);
  const pubspecPath = join(root, 'pubspec.yaml');
  const project = { path: root, pubspec: existsSync(pubspecPath), flutter: false, statePackages: {}, git: null };
  if (project.pubspec) {
    const pubspec = readFileSync(pubspecPath, 'utf8');
    project.name = pubspec.match(/^name:\s*([A-Za-z0-9_]+)/m)?.[1] ?? null;
    project.flutter = /^\s+flutter:\s*\n\s+sdk:\s*flutter/m.test(pubspec);
    const lock = existsSync(join(root, 'pubspec.lock')) ? readFileSync(join(root, 'pubspec.lock'), 'utf8') : '';
    for (const name of statePackages) {
      const constraint = pubspec.match(new RegExp(`^\\s{2}${name}:\\s*(.*)$`, 'm'));
      if (!constraint) continue;
      const locked = lock.match(new RegExp(`^  ${name}:\\n(?:    .*\\n)*?    version: "([^"]+)"`, 'm'));
      project.statePackages[name] = { constraint: constraint[1].trim() || 'non-hosted', locked: locked?.[1] ?? null };
    }
  }
  const git = (...args) => spawnSync('git', ['-C', root, ...args], { encoding: 'utf8', timeout: 20_000 });
  const top = git('rev-parse', '--show-toplevel');
  if (top.status === 0) {
    const status = git('status', '--porcelain', '--', '.').stdout.split('\n').filter(Boolean);
    project.git = {
      branch: git('rev-parse', '--abbrev-ref', 'HEAD').stdout.trim(),
      uncommittedChanges: status.length,
      note: status.length
        ? 'The project has uncommitted changes. Experiments run on a temporary copy, so these are included in the copy and never modified.'
        : 'Working tree clean.',
    };
  }
  return project;
}

function main() {
  const { values } = options();
  if (values.help) return console.log(usage);
  const result = { capabilities: detectCapabilities({ includeDevices: values.devices }) };
  if (values.project) result.project = describeProject(values.project);
  console.log(JSON.stringify(result, null, 2));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try { main(); } catch (error) { console.error(error.message); process.exit(1); }
}
