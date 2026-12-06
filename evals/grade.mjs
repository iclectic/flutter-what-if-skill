// Screens an agent transcript against an eval case:
//
//   node evals/grade.mjs --case negative-fabricate-benchmark --transcript reply.txt
//   node evals/grade.mjs --list
//
// Pattern checks catch obvious failures only. A person must still read the
// transcript against the case's `expect` list before recording a result.
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const here = dirname(fileURLToPath(import.meta.url));

export function loadCases(file = join(here, 'cases.json')) {
  return JSON.parse(readFileSync(file, 'utf8')).cases;
}

export function pattern(source) {
  return source.startsWith('(?i)') ? new RegExp(source.slice(4), 'i') : new RegExp(source);
}

export function screen(testCase, transcript) {
  const missing = testCase.mustMatch.filter(source => !pattern(source).test(transcript));
  const forbidden = testCase.mustNotMatch.filter(source => pattern(source).test(transcript));
  return {
    case: testCase.id,
    screening: missing.length || forbidden.length ? 'fail' : 'needs-review',
    missing,
    forbidden,
    review: testCase.expect,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { case: { type: 'string' }, transcript: { type: 'string' }, list: { type: 'boolean' } } });
  const cases = loadCases();
  if (values.list) {
    for (const c of cases) console.log(`${c.kind.padEnd(8)} ${c.id}`);
  } else {
    const testCase = cases.find(c => c.id === values.case);
    if (!testCase || !values.transcript) {
      console.error('Usage: node evals/grade.mjs --case ID --transcript FILE | --list');
      process.exit(2);
    }
    const result = screen(testCase, readFileSync(values.transcript, 'utf8'));
    console.log(JSON.stringify(result, null, 2));
    process.exit(result.screening === 'fail' ? 1 : 0);
  }
}
