#!/usr/bin/env node
// Scaffold a new experiment: the experiment file, a variants library and a
// test with one workload. Files are written to a workspace directory, never
// into the project under investigation, and existing files are never replaced.
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { validateExperiment } from './validate.mjs';

const templates = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'templates');
const usage = `Usage: node scripts/new-experiment.mjs --id ID --title TITLE --question TEXT
                                      --variants BASELINE,CANDIDATE[,...] --workspace DIR
                                      [--project DIR]

  --workspace DIR  Experiment workspace (an isolated copy, or a new package)
  --project DIR    The original project; the workspace may not be inside it`;

const options = () => parseArgs({ options: {
  id: { type: 'string' }, title: { type: 'string' }, question: { type: 'string' },
  variants: { type: 'string' }, workspace: { type: 'string' }, project: { type: 'string' },
  help: { type: 'boolean', short: 'h' },
} });

const idPattern = /^[a-z0-9][a-z0-9-]{0,62}$/;
const snake = id => id.replace(/-/g, '_');
const camel = id => id.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
const fill = (template, values) => template.replace(/\{\{([A-Z_]+)\}\}/g, (_, key) => {
  if (!(key in values)) throw new Error(`Template placeholder ${key} has no value.`);
  return values[key];
});

export function scaffold({ id, title, question, variants, workspace, project }) {
  if (!idPattern.test(id ?? '')) throw new Error('--id must be lowercase letters, digits and hyphens.');
  if (!title?.trim() || !question?.trim()) throw new Error('--title and --question are required.');
  const ids = (variants ?? '').split(',').map(v => v.trim()).filter(Boolean);
  if (ids.length < 2) throw new Error('--variants needs a baseline and at least one candidate.');
  for (const variant of ids) if (!idPattern.test(variant)) throw new Error(`Variant id "${variant}" is not valid.`);
  if (new Set(ids).size !== ids.length) throw new Error('Variant ids must be unique.');
  if (!workspace) throw new Error('--workspace is required.');
  const root = resolve(workspace);
  if (project) {
    const original = realpathSync(resolve(project));
    const rel = relative(original, existsSync(root) ? realpathSync(root) : root);
    if (!rel.startsWith('..') && !rel.startsWith('/')) throw new Error('The workspace is inside the original project. Create an isolated copy first.');
  }
  const testPath = `test/what_if/${snake(id)}_test.dart`;
  const libDir = `lib/what_if/${snake(id)}`;
  const files = {
    [`what_if/experiments/${id}.json`]: fill(readFileSync(join(templates, 'experiment.json.tmpl'), 'utf8'), {
      ID: id,
      TITLE: JSON.stringify(title).slice(1, -1),
      QUESTION: JSON.stringify(question).slice(1, -1),
      BASELINE: ids[0],
      TEST_PATH: testPath,
      VARIANT_OBJECTS: ids.map((variant, index) => `    ${JSON.stringify({
        id: variant,
        label: variant,
        summary: index ? 'Replace: what this variant changes.' : 'The original implementation.',
        files: [`${libDir}/${snake(variant)}.dart`],
        variables: index ? 1 : 0,
      })}`).join(',\n'),
    }),
    [`${libDir}/variants.dart`]: fill(readFileSync(join(templates, 'variants.dart.tmpl'), 'utf8'), {
      ID: id,
      TITLE: title.replace(/[\r\n]/g, ' ').replace(/\*\//g, ''),
      VARIANT_ENTRIES: ids.map(variant => `  '${variant}': ${camel(variant)}.app,`).join('\n'),
    }).replace("import 'package:flutter/material.dart';\n", `import 'package:flutter/material.dart';\n\n${ids.map(variant => `import '${snake(variant)}.dart' as ${camel(variant)};`).join('\n')}\n`),
    [testPath]: fill(readFileSync(join(templates, 'test.dart.tmpl'), 'utf8'), {
      TITLE: title.replace(/[\r\n]/g, ' '),
      TEST_PATH: testPath,
      VARIANTS_IMPORT: `../../${libDir}/variants.dart`,
    }),
  };
  for (const variant of ids) {
    files[`${libDir}/${snake(variant)}.dart`] = `import 'package:flutter/material.dart';
import 'package:what_if_probe/what_if_probe.dart';

/// ${variant}: copy the code under test here and change one variable.
class Screen extends StatelessWidget {
  const Screen({super.key});

  @override
  Widget build(BuildContext context) {
    WhatIf.build(context, 'Screen');
    return const Text('Replace with the code under test');
  }
}

Widget app() => const Screen();
`;
  }
  const experiment = JSON.parse(files[`what_if/experiments/${id}.json`]);
  const { errors } = validateExperiment(experiment);
  if (errors.length) throw new Error(`The generated experiment is invalid:\n  ${errors.join('\n  ')}`);
  for (const path of Object.keys(files)) {
    if (existsSync(join(root, path))) throw new Error(`${path} already exists in the workspace; nothing was written.`);
  }
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content, { flag: 'wx' });
  }
  return Object.keys(files);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { values } = options();
  try {
    if (values.help) console.log(usage);
    else for (const path of scaffold(values)) console.log(`created ${path}`);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
