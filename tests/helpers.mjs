import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const skillRoot = join(repoRoot, 'flutter-what-if');
export const fixtures = join(repoRoot, 'fixtures');
export const recordedIds = readdirSync(join(skillRoot, 'assets', 'recorded'))
  .filter(name => name.endsWith('.json'))
  .map(name => name.slice(0, -5))
  .sort();

export const readJson = path => JSON.parse(readFileSync(path, 'utf8'));
export const recorded = id => readJson(join(skillRoot, 'assets', 'recorded', `${id}.json`));
export const payloads = () => readJson(join(fixtures, 'malicious', 'payloads.json')).payloads;
const sha256 = text => createHash('sha256').update(text).digest('hex');

/**
 * A structurally valid evidence record whose every human-readable string
 * carries a markup or script payload.
 */
export async function maliciousRecord(id = 'state-ownership') {
  const { analyse } = await import(join(skillRoot, 'experiment-engine', 'analyse.mjs'));
  const record = structuredClone(recorded(id));
  const list = payloads();
  let next = 0;
  const p = () => list[next++ % list.length];
  const e = record.experiment;
  e.title = `${e.title} ${p()}`;
  e.question = p();
  e.summary = p();
  for (const key of Object.keys(e.levels ?? {})) e.levels[key] = p();
  e.hypothesis.statement = p();
  e.hypothesis.intervention = p();
  e.hypothesis.falsification = [p(), p()];
  for (const variant of e.variants) { variant.label = `${variant.label} ${p()}`; variant.summary = p(); }
  for (const contract of e.contracts) contract.title = p();
  for (const workload of e.workloads) { workload.label = p(); for (const step of workload.interactions) step.label = p(); }
  for (const node of e.graph?.nodes ?? []) { node.label = p(); node.detail = p(); }
  for (const edge of e.graph?.edges ?? []) edge.label = p();
  e.references = [{ title: p(), url: 'https://example.com/"><script>window.__whatIfPwned=1</script>' }];
  e.references[0].url = 'https://example.com/%22%3E%3Cscript%3E';
  e.limitations = [p(), p()];
  for (const byVariant of Object.values(record.traces)) {
    for (const trace of Object.values(byVariant)) {
      for (const step of trace.steps) {
        step.label = p();
        if (Array.isArray(step.observations.visible)) step.observations.visible = [p(), ...step.observations.visible];
        step.observations.errors = step.index === 1 ? [p()] : step.observations.errors;
        for (const event of step.events) if (event.label) event.label = `${event.label}${p()}`.slice(0, 200);
      }
    }
  }
  for (const source of record.sources) {
    source.content = `// ${p()}\n${source.content}\nconst evil = '${p().replace(/'/g, '')}';\n`;
    source.sha256 = sha256(source.content);
  }
  record.run.host.cpu = p();
  record.run.reproduce = [p()];
  record.run.problems = [p()];
  record.analysis = analyse(e, record.traces, record.run.tests ?? []);
  return record;
}
