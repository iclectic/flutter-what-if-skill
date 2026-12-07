// Build a re-run command from integer lists. Never interpolates results:
// changing sizes only changes the command string.

export function parseIntList(value) {
  const parts = Array.isArray(value) ? value : String(value ?? '').split(/[,\s]+/);
  return [...new Set(parts.map(part => Number(String(part).trim())).filter(n => Number.isInteger(n) && n > 0))]
    .sort((a, b) => a - b);
}

export function rerunCommand({ lab, sizes, lookups, samples } = {}) {
  if (!lab || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(lab)) throw new Error('A laboratory id is required.');
  const parts = [`node scripts/run.mjs --lab ${lab}`];
  const sizeList = parseIntList(sizes);
  const lookupList = parseIntList(lookups);
  if (sizeList.length) parts.push(`--sizes ${sizeList.join(',')}`);
  if (lookupList.length) parts.push(`--lookups ${lookupList.join(',')}`);
  if (samples != null && samples !== '') {
    const count = Number(samples);
    if (!Number.isInteger(count) || count < 1) throw new Error('samples must be a positive integer.');
    parts.push(`--samples ${count}`);
  }
  return parts.join(' ');
}
