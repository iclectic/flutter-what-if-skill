import { spawnSync } from 'node:child_process';
import { statfsSync, accessSync, constants } from 'node:fs';
import os from 'node:os';

const probe = (command, args, timeout = 60_000) => {
  const result = spawnSync(command, args, { encoding: 'utf8', timeout, shell: false });
  if (result.error || result.status !== 0) return null;
  return result.stdout.trim();
};

/** Read Flutter's machine-readable version, or null when Flutter is absent. */
export function flutterVersion() {
  const output = probe('flutter', ['--version', '--machine'], 120_000);
  if (!output) return null;
  try {
    const json = JSON.parse(output.slice(output.indexOf('{')));
    return {
      version: json.frameworkVersion,
      channel: json.channel,
      revision: json.frameworkRevision,
      engine: json.engineRevision,
      dart: json.dartSdkVersion,
      devtools: json.devToolsVersion,
    };
  } catch {
    return null;
  }
}

export function dartVersion() {
  const output = probe('dart', ['--version']);
  return output ? output.replace(/^Dart SDK version:\s*/, '') : null;
}

export function hostDescription() {
  const cpus = os.cpus();
  return {
    os: `${os.type()} ${os.release()} (${os.arch()})`,
    cpu: cpus[0]?.model ?? 'unknown',
    cpus: cpus.length,
    memoryGiB: Math.round(os.totalmem() / 2 ** 30),
    node: process.version,
    loadAverage: os.loadavg().map(value => Math.round(value * 100) / 100),
  };
}

function writable(path) {
  try { accessSync(path, constants.W_OK); return true; } catch { return false; }
}

/**
 * Capabilities relevant to choosing an experiment mode. Nothing here
 * installs software, starts devices or contacts the network.
 */
export function detectCapabilities({ includeDevices = false } = {}) {
  const flutter = flutterVersion();
  const dart = flutter ? flutter.dart : dartVersion();
  const tmp = os.tmpdir();
  let freeGiB = null;
  try {
    const stats = statfsSync(tmp);
    freeGiB = Math.round((stats.bavail * stats.bsize) / 2 ** 30 * 10) / 10;
  } catch { /* statfs is unavailable on some platforms */ }
  const chrome = ['google-chrome', 'chromium', 'chromium-browser'].find(command => probe(command, ['--version'], 10_000));
  let devices = null;
  if (includeDevices && flutter) {
    const output = probe('flutter', ['devices', '--machine'], 120_000);
    try { devices = JSON.parse(output.slice(output.indexOf('['))).map(d => ({ id: d.id, name: d.name, platform: d.targetPlatform, emulator: d.emulator })); } catch { devices = []; }
  }
  const capabilities = {
    flutter,
    dart,
    node: process.version,
    git: probe('git', ['--version']),
    browser: chrome ?? null,
    devices,
    tempDirectory: { path: tmp, writable: writable(tmp), freeGiB },
    host: hostDescription(),
  };
  capabilities.modes = {
    guided: true,
    'source-analysis': true,
    'ast-analysis': !!dart,
    'controlled-experiment': !!flutter,
    'micro-benchmark': !!dart,
    'profile-mode-frames': devices === null ? 'unknown (run with --devices)' : devices.some(d => !d.emulator && d.platform !== 'web-javascript'),
    'visual-verification': !!chrome,
  };
  return capabilities;
}
