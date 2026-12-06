import { join } from 'node:path';
import { execute } from './flutter.mjs';

const integerList = value => {
  const list = String(value).split(',').map(part => Number(part.trim()));
  if (!list.length || list.some(n => !Number.isInteger(n) || n < 1 || n > 1_000_000)) throw new Error(`Expected a comma-separated list of positive integers, got “${value}”.`);
  return list;
};

/**
 * Compiles the experiment's benchmark ahead of time inside the isolated copy
 * and runs it. Returns the parsed raw samples and the commands executed.
 */
export async function runBenchmark(experiment, packageDir, { sizes, lookups, samples, timeoutMs, commands }) {
  const spec = experiment.benchmark;
  const exe = join(packageDir, '.what-if-benchmark');
  const compile = await execute('dart', ['compile', 'exe', spec.entry, '-o', exe], { cwd: packageDir, timeoutMs });
  commands.push({ command: `dart compile exe ${spec.entry}`, code: compile.code, durationMs: compile.durationMs });
  if (compile.code !== 0) throw new Error(`Benchmark compilation failed:\n${compile.stderr.slice(-1500)}`);
  const args = [
    '--sizes', integerList(sizes ?? spec.sizes.join(',')).join(','),
    '--lookups', integerList(lookups ?? spec.lookups.join(',')).join(','),
    '--samples', String(integerList(samples ?? spec.samples)[0]),
    '--seed', String(spec.seed),
  ];
  const run = await execute(exe, args, { cwd: packageDir, timeoutMs });
  commands.push({ command: `${spec.entry.replace(/\.dart$/, '')} ${args.join(' ')}`, code: run.code, durationMs: run.durationMs });
  if (run.code !== 0) throw new Error(`Benchmark failed:\n${run.stderr.slice(-1500)}`);
  const raw = JSON.parse(run.stdout);
  if (raw.schema !== 'what-if/benchmark-raw@1' || !Array.isArray(raw.results)) throw new Error('The benchmark produced unexpected output.');
  return { raw, args };
}
