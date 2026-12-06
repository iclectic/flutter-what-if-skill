#!/usr/bin/env node
// Static, read-only inspection of a Flutter project with the bundled Dart AST
// analyser. The project is parsed, never built or executed, and nothing is
// written inside it.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import os from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const analysisDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'analysis');
const usage = `Usage: node scripts/inspect-project.mjs PROJECT [--out FILE] [--include-tests] [--summary]

  --out FILE        Write the JSON report here (must be outside PROJECT)
  --include-tests   Also parse PROJECT/test
  --summary         Print a short human-readable summary instead of JSON`;

const options = () => parseArgs({ allowPositionals: true, options: {
  out: { type: 'string' }, 'include-tests': { type: 'boolean' }, summary: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
} });

export function insideDirectory(path, directory) {
  const rel = relative(directory, path);
  return rel === '' || (!rel.startsWith('..') && !rel.startsWith('/'));
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: 'utf8', timeout: 300_000, ...options });
  if (result.error?.code === 'ENOENT') throw new Error(`${command} was not found. Static inspection needs the Dart SDK; without it, fall back to reading the source (source-based mode).`);
  if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} failed:\n${(result.stderr || result.stdout).slice(-2000)}`);
  return result.stdout;
}

function main() {
  const { values, positionals } = options();
  if (values.help || positionals.length !== 1) return console.log(usage);
  const project = realpathSync(resolve(positionals[0]));
  if (values.out && insideDirectory(resolve(values.out), project)) throw new Error('Refusing to write inside the inspected project. Choose an --out path outside it.');
  const scratch = mkdtempSync(join(os.tmpdir(), 'what-if-inspect-'));
  const out = resolve(values.out ?? join(scratch, 'analysis.json'));
  try {
    if (!existsSync(join(analysisDir, '.dart_tool', 'package_config.json'))) {
      run('dart', ['pub', 'get', '--offline'], { cwd: analysisDir });
    }
    const args = ['run', 'bin/what_if_analyse.dart', project, '--out', out];
    if (values['include-tests']) args.push('--include-tests');
    run('dart', args, { cwd: analysisDir });
    const report = JSON.parse(readFileSync(out, 'utf8'));
    if (values.summary) {
      console.log(`${report.files.analysed} files parsed, ${report.files.skipped.length} skipped, ${report.findings.length} findings (statically inferred).`);
      for (const suggestion of report.suggestions) {
        console.log(`\n${suggestion.lab}: ${suggestion.reason}`);
        for (const id of suggestion.findings) {
          const finding = report.findings.find(f => f.id === id);
          console.log(`  ${finding.file}:${finding.line}  ${finding.kind}  (${finding.confidence} confidence)`);
        }
      }
    } else if (!values.out) {
      process.stdout.write(readFileSync(out, 'utf8'));
    }
    if (values.out) console.error(`Wrote ${out}`);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try { main(); } catch (error) { console.error(error.message); process.exit(1); }
}
