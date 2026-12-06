import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, lstatSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import os from 'node:os';
import { basename, isAbsolute, join, resolve } from 'node:path';

const excluded = new Set(['.dart_tool', 'build', '.git', '.idea', 'node_modules', '.packages']);

/**
 * Copy a Flutter package into a fresh temporary directory. The original is
 * only read. Relative path dependencies are rewritten to absolute paths in the
 * copy so it resolves the same packages as the original.
 */
export function isolatePackage(packageDir, { label = 'experiment', into } = {}) {
  const source = resolve(packageDir);
  if (!existsSync(join(source, 'pubspec.yaml'))) throw new Error(`No pubspec.yaml in ${source}`);
  if (into && existsSync(into) && readdirSync(into).length) throw new Error(`${into} is not empty; choose a new workspace directory.`);
  const root = into ? resolve(into) : mkdtempSync(join(os.tmpdir(), `what-if-${label.replace(/[^a-z0-9-]/gi, '')}-`));
  const target = join(root, basename(source));
  const skippedLinks = [];
  cpSync(source, target, {
    recursive: true,
    filter: path => {
      if (excluded.has(basename(path))) return false;
      // A link could point outside the package, letting the experiment read or write the user's files.
      if (path !== source && lstatSync(path).isSymbolicLink()) {
        skippedLinks.push(path.slice(source.length + 1));
        return false;
      }
      return true;
    },
  });
  const pubspecPath = join(target, 'pubspec.yaml');
  const pubspec = readFileSync(pubspecPath, 'utf8').replace(/^(\s+path:\s*)(['"]?)([^'"\n]+)\2\s*$/gm, (line, prefix, quote, path) =>
    isAbsolute(path) ? line : `${prefix}${JSON.stringify(resolve(source, path))}`);
  writeFileSync(pubspecPath, pubspec);
  return {
    root,
    packageDir: target,
    strategy: 'temporary-copy',
    skippedLinks,
    cleanup: () => rmSync(root, { recursive: true, force: true }),
  };
}

/**
 * Create a detached git worktree of HEAD for experiments that need the whole
 * repository. Uncommitted changes in the user's checkout are not copied and
 * are never touched; the caller is told when they exist.
 */
export function isolateWorktree(repoDir, { label = 'experiment' } = {}) {
  const git = (...args) => spawnSync('git', ['-C', repoDir, ...args], { encoding: 'utf8' });
  const top = git('rev-parse', '--show-toplevel');
  if (top.status !== 0) throw new Error(`${repoDir} is not inside a git repository`);
  const dirty = git('status', '--porcelain').stdout.trim().length > 0;
  const root = mkdtempSync(join(os.tmpdir(), `what-if-${label.replace(/[^a-z0-9-]/gi, '')}-wt-`));
  const target = join(root, 'worktree');
  const add = git('worktree', 'add', '--detach', target, 'HEAD');
  if (add.status !== 0) throw new Error(`git worktree add failed: ${add.stderr}`);
  return {
    root,
    packageDir: target,
    strategy: 'git-worktree',
    uncommittedChangesExcluded: dirty,
    cleanup: () => {
      git('worktree', 'remove', '--force', target);
      rmSync(root, { recursive: true, force: true });
    },
  };
}

/**
 * A digest of every path, size and modification time under a package, used to
 * check that an experiment left the original untouched.
 */
export function fingerprint(packageDir) {
  const hash = createHash('sha256');
  const walk = directory => {
    for (const name of readdirSync(directory).sort()) {
      if (excluded.has(name)) continue;
      const path = join(directory, name);
      const stats = lstatSync(path);
      hash.update(`${path.slice(packageDir.length)}\0${stats.size}\0${stats.mtimeMs}\n`);
      if (stats.isDirectory()) walk(path);
    }
  };
  walk(resolve(packageDir));
  return hash.digest('hex');
}
