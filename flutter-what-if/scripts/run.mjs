#!/usr/bin/env node
// Execute a What-If experiment in an isolated copy and write an evidence record.
import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { assembleEvidence, collectArtifacts, collectSources, loadExperiment } from '../experiment-engine/node/evidence.mjs';
import { flutterVersion, hostDescription } from '../experiment-engine/node/environment.mjs';
import { execute, lockedVersions, parseTestReport } from '../experiment-engine/node/flutter.mjs';
import { fingerprint, isolatePackage } from '../experiment-engine/node/isolate.mjs';
import { runBenchmark } from '../experiment-engine/node/benchmark.mjs';
import { summariseBenchmark } from '../experiment-engine/benchmark.mjs';

const skillRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const usage = `Usage:
  node scripts/run.mjs --lab ID [--out FILE] [--allow-network] [--timeout SECONDS] [--keep]
                       [--sizes 4,16,64] [--lookups 1,4] [--samples 21] [--skip-benchmark]
  node scripts/run.mjs --experiment FILE --package DIR [--out FILE] [--allow-network]
  node scripts/run.mjs --list

Runs the experiment's Flutter tests in a temporary copy of the package, never
in place. Dependencies are resolved offline unless --allow-network is given.`;

const { values } = parseArgs({ options: {
  lab: { type: 'string' }, experiment: { type: 'string' }, package: { type: 'string' },
  out: { type: 'string' }, timeout: { type: 'string', default: '900' },
  'allow-network': { type: 'boolean' }, keep: { type: 'boolean' }, list: { type: 'boolean' },
  sizes: { type: 'string' }, lookups: { type: 'string' }, samples: { type: 'string' }, 'skip-benchmark': { type: 'boolean' },
  help: { type: 'boolean', short: 'h' },
} });

const labsDir = join(skillRoot, 'labs');
const log = message => process.stderr.write(`${message}\n`);

async function main() {
  if (values.help) return console.log(usage);
  if (values.list) {
    for (const name of readdirSync(join(labsDir, 'experiments')).sort()) {
      const experiment = JSON.parse(readFileSync(join(labsDir, 'experiments', name), 'utf8'));
      console.log(`${experiment.id}\t${experiment.title}`);
    }
    return;
  }
  const experimentPath = values.lab ? join(labsDir, 'experiments', `${values.lab}.json`) : values.experiment;
  if (!experimentPath) throw new Error(usage);
  if (!existsSync(experimentPath)) throw new Error(`Unknown experiment: ${values.lab ?? experimentPath}. Use --list.`);
  const experiment = loadExperiment(experimentPath);
  const packageDir = resolve(values.lab ? labsDir : values.package ?? '');
  if (!values.lab && !values.package) throw new Error('--package is required with --experiment.');
  const out = resolve(values.out ?? `what-if-${experiment.id}-evidence.json`);
  const capturedAt = new Date().toISOString();
  const sources = collectSources(experiment, packageDir);
  const reproduce = values.lab
    ? [`node scripts/run.mjs --lab ${experiment.id} --out evidence.json`, `cd labs && WHAT_IF_OUT=/tmp/what-if-traces flutter test ${experiment.test}`]
    : [`node scripts/run.mjs --experiment ${experimentPath} --package ${packageDir} --out evidence.json`];
  const base = { capturedAt, host: hostDescription(), reproduce, sourceRoot: values.lab ? 'flutter-what-if/labs' : 'user package' };

  const flutter = flutterVersion();
  if (!flutter) {
    const evidence = assembleEvidence({ experiment, sources, run: { ...base, status: 'not-executed', reason: 'Flutter SDK not found on PATH.', tests: [] } });
    writeOut(out, evidence);
    log('Flutter is not available. Wrote a not-executed evidence record; no results were fabricated.');
    process.exitCode = 2;
    return;
  }

  const before = fingerprint(packageDir);
  const isolation = isolatePackage(packageDir, { label: experiment.id });
  log(`Isolated copy: ${isolation.packageDir}`);
  const timeoutMs = Number(values.timeout) * 1000;
  try {
    const commands = [];
    let pub = await execute('flutter', ['pub', 'get', '--offline'], { cwd: isolation.packageDir, timeoutMs });
    commands.push({ command: 'flutter pub get --offline', code: pub.code, durationMs: pub.durationMs });
    if (pub.code !== 0) {
      if (!values['allow-network']) {
        throw new Error('Offline dependency resolution failed. Re-run with --allow-network to let `flutter pub get` download the pinned packages from pub.dev.');
      }
      pub = await execute('flutter', ['pub', 'get'], { cwd: isolation.packageDir, timeoutMs });
      commands.push({ command: 'flutter pub get', code: pub.code, durationMs: pub.durationMs });
      if (pub.code !== 0) throw new Error(`flutter pub get failed:\n${pub.stderr.slice(-2000)}`);
    }
    const packages = lockedVersions(readFileSync(join(isolation.packageDir, 'pubspec.lock'), 'utf8'));
    const outDir = join(isolation.root, 'out');
    mkdirSync(outDir, { recursive: true });
    log(`Running ${experiment.test} …`);
    const test = await execute('flutter', ['test', experiment.test, '--reporter', 'json'], {
      cwd: isolation.packageDir, timeoutMs, env: { WHAT_IF_OUT: outDir },
    });
    commands.push({ command: `flutter test ${experiment.test} --reporter json`, code: test.code, durationMs: test.durationMs, timedOut: test.timedOut });
    const tests = parseTestReport(test.stdout);
    const { traces, artifacts, problems } = collectArtifacts(outDir, experiment.id);

    const verification = await verifyRegressionTests(artifacts, isolation.packageDir, timeoutMs, commands);
    if (experiment.benchmark && !values['skip-benchmark']) {
      log('Compiling and running the benchmark …');
      const { raw, args } = await runBenchmark(experiment, isolation.packageDir, { sizes: values.sizes, lookups: values.lookups, samples: values.samples, timeoutMs, commands });
      const rerun = `node scripts/run.mjs --lab ${experiment.id} --lookups ${args[3]} --samples ${args[5]}`;
      artifacts.benchmark = summariseBenchmark(raw, experiment, { command: rerun });
    }
    const run = {
      ...base,
      status: test.timedOut ? 'timed-out' : Object.keys(traces).length ? 'executed' : 'failed',
      isolation: { strategy: isolation.strategy, originalModified: fingerprint(packageDir) !== before, skippedLinks: isolation.skippedLinks },
      environment: { flutter, packages: pick(packages, ['provider', 'flutter_riverpod', 'flutter_bloc', 'bloc', 'collection']) },
      commands,
      tests,
      problems,
      stderrTail: test.code === 0 ? undefined : test.stderr.slice(-1500),
    };
    if (verification.length) artifacts.regressionVerification = verification;
    const evidence = assembleEvidence({ experiment, run, traces, artifacts, sources, extra: comparisonsFrom(artifacts) });
    writeOut(out, evidence);
    const passed = tests.filter(t => t.result === 'success').length;
    log(`${passed}/${tests.length} tests passed. ${Object.values(traces).reduce((n, w) => n + Object.keys(w).length, 0)} traces recorded.`);
    for (const [id, outcome] of Object.entries(evidence.analysis.outcomes)) log(`  ${id}: ${outcome.class}`);
    log(`Conclusion: ${evidence.analysis.conclusion.text}`);
  } finally {
    if (values.keep) log(`Kept ${isolation.root}`);
    else isolation.cleanup();
  }
}

/**
 * Generated regression tests are written into the isolated copy and executed
 * once per variant, so the evidence records whether the test really separates
 * the implementations rather than assuming it does.
 */
async function verifyRegressionTests(artifacts, packageDir, timeoutMs, commands) {
  const results = [];
  for (const [name, artifact] of Object.entries(artifacts)) {
    if (!name.startsWith('regression--') || !artifact?.source) continue;
    const file = `test/generated/${name.replace(/[^a-z0-9-]/g, '').replace(/-/g, '_')}_test.dart`;
    mkdirSync(join(packageDir, 'test/generated'), { recursive: true });
    writeFileSync(join(packageDir, file), artifact.source);
    for (const [variant, expected] of Object.entries(artifact.expectations ?? {})) {
      const run = await execute('flutter', ['test', file, `--dart-define=WHAT_IF_VARIANT=${variant}`, '--reporter', 'json'], { cwd: packageDir, timeoutMs });
      commands.push({ command: `flutter test ${file} --dart-define=WHAT_IF_VARIANT=${variant}`, code: run.code, durationMs: run.durationMs });
      const actual = run.code === 0 ? 'pass' : 'fail';
      results.push({ artifact: name, file, variant, expected, actual, confirmed: expected === actual });
    }
  }
  return results;
}

function comparisonsFrom(artifacts) {
  const comparisons = artifacts.benchmark?.comparisons;
  return comparisons ? { comparisons } : {};
}

const pick = (object, keys) => Object.fromEntries(keys.filter(key => object[key]).map(key => [key, object[key]]));

function writeOut(path, evidence) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(evidence, null, 1));
  console.log(path);
}

main().catch(error => { log(error.message); process.exitCode = 1; });
