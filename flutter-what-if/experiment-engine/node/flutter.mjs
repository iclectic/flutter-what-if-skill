import { spawn } from 'node:child_process';

/** Run a command with a hard timeout, capturing output. Never uses a shell. */
export function execute(command, args, { cwd, env = {}, timeoutMs = 600_000 } = {}) {
  return new Promise(resolvePromise => {
    const started = Date.now();
    const child = spawn(command, args, { cwd, env: { ...process.env, ...env }, shell: false });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL'); }, timeoutMs);
    child.stdout.on('data', chunk => { stdout += chunk; });
    child.stderr.on('data', chunk => { stderr += chunk; });
    child.on('error', error => {
      clearTimeout(timer);
      resolvePromise({ code: null, stdout, stderr: String(error), timedOut, durationMs: Date.now() - started });
    });
    child.on('close', code => {
      clearTimeout(timer);
      resolvePromise({ code, stdout, stderr, timedOut, durationMs: Date.now() - started });
    });
  });
}

/** Parse `flutter test --reporter json` output into named results. */
export function parseTestReport(stdout) {
  const names = new Map();
  const results = [];
  for (const line of stdout.split('\n')) {
    if (!line.startsWith('{')) continue;
    let event;
    try { event = JSON.parse(line); } catch { continue; }
    if (event.type === 'testStart') names.set(event.test.id, event.test.name);
    if (event.type === 'testDone' && !event.hidden) {
      results.push({ name: names.get(event.testID) ?? `test ${event.testID}`, result: event.result, skipped: !!event.skipped, timeMs: event.time });
    }
  }
  return results;
}

/** Parse the `packages:` section of a pubspec.lock into name → version. */
export function lockedVersions(lockText) {
  const versions = {};
  let current = null;
  for (const line of lockText.split('\n')) {
    const name = /^ {2}([a-z0-9_]+):\s*$/.exec(line);
    if (name) { current = name[1]; continue; }
    const version = /^ {4}version:\s*"([^"]+)"/.exec(line);
    if (version && current) versions[current] = version[1];
  }
  return versions;
}
