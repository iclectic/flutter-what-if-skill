// Builds a clean copy of the skill and a ZIP for upload, from the working
// tree, without build outputs or caches:
//
//   node tools/package.mjs [--out dist] [--check]
//
// --check only verifies that the skill is ready to package. Writes nothing
// outside --out and never publishes anything.
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { crc32, deflateRawSync } from 'node:zlib';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const skillDir = join(repo, 'flutter-what-if');
const excludedNames = new Set(['.dart_tool', 'build', 'node_modules', '.flutter-plugins', '.flutter-plugins-dependencies', '.DS_Store', '.packages', '.idea']);

export function skillFiles(dir = skillDir) {
  const files = [];
  const walk = current => {
    for (const name of readdirSync(current).sort()) {
      if (excludedNames.has(name) || name.endsWith('.log') || name.endsWith('.iml')) continue;
      const path = join(current, name);
      const stat = lstatSync(path);
      if (stat.isSymbolicLink()) throw new Error(`Refusing to package a symbolic link: ${relative(dir, path)}`);
      if (stat.isDirectory()) walk(path);
      else files.push(relative(dir, path).split(sep).join('/'));
    }
  };
  walk(dir);
  return files;
}

function frontmatter(text) {
  const match = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (!match) return null;
  return Object.fromEntries(match[1].split('\n').map(line => /^([a-z-]+):\s*(.*)$/.exec(line)).filter(Boolean).map(m => [m[1], m[2]]));
}

export function checkSkill(dir = skillDir) {
  const problems = [];
  const skill = readFileSync(join(dir, 'SKILL.md'), 'utf8');
  const meta = frontmatter(skill);
  if (!meta) problems.push('SKILL.md has no frontmatter.');
  else {
    if (meta.name !== 'flutter-what-if') problems.push(`SKILL.md name is ${meta.name}, expected flutter-what-if.`);
    if (!meta.description || meta.description.length > 1024) problems.push('SKILL.md description must be present and at most 1024 characters.');
  }
  for (const [, link] of skill.matchAll(/\]\(((?!https?:)[^)#]+)\)/g)) {
    if (!existsSync(join(dir, link))) problems.push(`SKILL.md links to a missing file: ${link}`);
  }
  const version = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).version;
  const compatibility = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
  if (compatibility.version !== version) problems.push(`compatibility.json version ${compatibility.version} differs from package.json ${version}.`);
  for (const entry of [...compatibility.packages, ...compatibility.browsers]) {
    if (entry.evidence && !existsSync(join(entry.evidence.startsWith('tests/') ? repo : dir, entry.evidence))) {
      problems.push(`compatibility.json cites missing evidence: ${entry.evidence}`);
    }
  }
  return { problems, version };
}

// A stored-or-deflated ZIP with fixed timestamps, so the same tree always
// produces the same bytes.
export function zip(entries) {
  const dosTime = 0;
  const dosDate = (2026 - 1980) << 9 | 1 << 5 | 1;
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const nameBytes = Buffer.from(name, 'utf8');
    const deflated = deflateRawSync(data, { level: 9 });
    const useDeflate = deflated.length < data.length;
    const body = useDeflate ? deflated : data;
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(useDeflate ? 8 : 0, 8);
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    locals.push(local, nameBytes, body);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(0x0314, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(useDeflate ? 8 : 0, 10);
    central.writeUInt16LE(dosTime, 12);
    central.writeUInt16LE(dosDate, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE((0o100644 << 16) >>> 0, 38);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBytes);
    offset += local.length + nameBytes.length + body.length;
  }
  const centralSize = centrals.reduce((sum, part) => sum + part.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, ...centrals, end]);
}

export function buildPackage(out) {
  const { problems, version } = checkSkill();
  if (problems.length) throw new Error(`The skill is not ready to package:\n- ${problems.join('\n- ')}`);
  const files = skillFiles();
  const target = join(out, 'flutter-what-if');
  rmSync(target, { recursive: true, force: true });
  for (const file of files) {
    mkdirSync(dirname(join(target, file)), { recursive: true });
    cpSync(join(skillDir, file), join(target, file));
  }
  const archive = zip(files.map(file => ({ name: `flutter-what-if/${file}`, data: readFileSync(join(skillDir, file)) })));
  const zipPath = join(out, 'flutter-what-if.zip');
  writeFileSync(zipPath, archive);
  return { version, files: files.length, folder: target, zip: zipPath, bytes: archive.length };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { out: { type: 'string', default: join(repo, 'dist') }, check: { type: 'boolean', default: false } } });
  try {
    if (values.check) {
      const { problems, version } = checkSkill();
      if (problems.length) throw new Error(problems.join('\n'));
      console.log(`flutter-what-if ${version}: ${skillFiles().length} files ready to package.`);
    } else {
      const result = buildPackage(resolve(values.out));
      console.log(`flutter-what-if ${result.version}: ${result.files} files`);
      console.log(`  folder ${relative(process.cwd(), result.folder)}`);
      console.log(`  zip    ${relative(process.cwd(), result.zip)} (${(result.bytes / 1024).toFixed(0)} KB)`);
    }
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
