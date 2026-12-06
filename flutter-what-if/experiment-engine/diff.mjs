// Line diff based on the longest common subsequence. Experiment sources are
// small, so the quadratic table is acceptable and keeps the output exact.

export function diffLines(before, after) {
  const a = before.replace(/\r\n/g, '\n').split('\n');
  const b = after.replace(/\r\n/g, '\n').split('\n');
  const n = a.length;
  const m = b.length;
  if (n * m > 4_000_000) throw new Error('Files are too large for the built-in diff.');
  const table = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  const lines = [];
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) {
      lines.push({ kind: 'same', text: a[i], before: i + 1, after: j + 1 });
      i++; j++;
    } else if (j < m && (i === n || table[i][j + 1] > table[i + 1][j])) {
      lines.push({ kind: 'added', text: b[j], after: j + 1 });
      j++;
    } else {
      lines.push({ kind: 'removed', text: a[i], before: i + 1 });
      i++;
    }
  }
  return lines;
}

/** Collapse unchanged runs to hunks with `context` lines around each change. */
export function hunks(lines, context = 3) {
  const keep = new Array(lines.length).fill(false);
  lines.forEach((line, index) => {
    if (line.kind === 'same') return;
    for (let k = Math.max(0, index - context); k <= Math.min(lines.length - 1, index + context); k++) keep[k] = true;
  });
  const result = [];
  let current = null;
  lines.forEach((line, index) => {
    if (!keep[index]) { current = null; return; }
    if (!current) { current = []; result.push(current); }
    current.push(line);
  });
  return result;
}

const noEol = '\u0000';

// Marks a last line without a newline so that it differs from the same text
// with one, as it does for patch tools.
function patchLines(text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  if (lines.at(-1) === '') lines.pop();
  else lines[lines.length - 1] += noEol;
  return lines.join('\n');
}

/** A unified diff that `git apply` and `patch` accept. */
export function unifiedDiff(before, after, beforeName, afterName) {
  const output = [`--- ${beforeName}`, `+++ ${afterName}`];
  for (const hunk of hunks(diffLines(patchLines(before), patchLines(after)))) {
    const firstBefore = hunk.find(line => line.before)?.before;
    const firstAfter = hunk.find(line => line.after)?.after;
    const beforeCount = hunk.filter(line => line.kind !== 'added').length;
    const afterCount = hunk.filter(line => line.kind !== 'removed').length;
    const start = beforeCount ? firstBefore : (hunk.findLast(line => line.before)?.before ?? 0);
    const startAfter = afterCount ? firstAfter : (hunk.findLast(line => line.after)?.after ?? 0);
    output.push(`@@ -${start},${beforeCount} +${startAfter},${afterCount} @@`);
    for (const line of hunk) {
      const prefix = line.kind === 'added' ? '+' : line.kind === 'removed' ? '-' : ' ';
      if (line.text.endsWith(noEol)) output.push(`${prefix}${line.text.slice(0, -1)}`, '\\ No newline at end of file');
      else output.push(`${prefix}${line.text}`);
    }
  }
  return output.join('\n') + '\n';
}
