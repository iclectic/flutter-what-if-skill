// Reports whether newer Flutter or package releases exist than the versions
// recorded in flutter-what-if/compatibility.json. Read-only: it prints a
// Markdown summary and changes nothing.
//
//   node tools/check-updates.mjs [--fail-on-update]
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(readFileSync(join(repo, 'flutter-what-if', 'compatibility.json'), 'utf8'));

async function json(url) {
  const response = await fetch(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`${url} returned ${response.status}`);
  return response.json();
}

async function latestFlutter() {
  const data = await json('https://storage.googleapis.com/flutter_infra_release/releases/releases_linux.json');
  const release = data.releases.find(r => r.hash === data.current_release.stable);
  return { flutter: release.version, dart: release.dart_sdk_version };
}

const latestPackage = name => json(`https://pub.dev/api/packages/${encodeURIComponent(name)}`).then(d => d.latest.version);

export function compare(manifestData, latest) {
  const rows = [];
  const runtime = name => manifestData.runtimes.find(r => r.name === name);
  rows.push({ name: 'Flutter', recorded: runtime('Flutter').verified.at(-1), latest: latest.flutter });
  rows.push({ name: 'Dart', recorded: runtime('Dart').verified.at(-1), latest: latest.dart });
  for (const pkg of manifestData.packages) rows.push({ name: pkg.name, recorded: pkg.pinned ?? 'not verified', latest: latest.packages[pkg.name] });
  return rows.map(row => ({ ...row, verified: row.recorded !== 'not verified', changed: row.recorded !== 'not verified' && row.latest !== undefined && row.recorded !== row.latest }));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const flutter = await latestFlutter();
  const packages = Object.fromEntries(await Promise.all(manifest.packages.map(async p => [p.name, await latestPackage(p.name)])));
  const rows = compare(manifest, { ...flutter, packages });
  console.log('| Component | Recorded | Latest | |\n| --- | --- | --- | --- |');
  for (const row of rows) console.log(`| ${row.name} | ${row.recorded} | ${row.latest ?? 'unknown'} | ${!row.verified ? 'No recorded lab' : row.changed ? 'Re-run the labs and claim tests' : 'Up to date'} |`);
  const changed = rows.filter(row => row.changed);
  console.log(changed.length
    ? `\n${changed.length} component(s) differ from the recorded versions. Recorded evidence remains valid for the versions it states; re-verify before updating compatibility.json.`
    : '\nAll recorded versions are current.');
  if (changed.length && process.argv.includes('--fail-on-update')) process.exitCode = 1;
}
