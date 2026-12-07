import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decisionDocument } from '../../flutter-what-if/experiment-engine/decision.mjs';
import { recorded } from '../helpers.mjs';

test('the break-even decision report rejects the index and does not invent a crossing', () => {
  const document = decisionDocument(recorded('break-even'));
  assert.equal(document.status, 'Rejected');
  assert.equal(document.conclusion, 'original-preferable');
  assert.match(document.markdown, /Original implementation preferable under tested conditions/);
  assert.doesNotMatch(document.markdown, /will be faster at any size/i);
  assert.match(document.markdown, /Benchmark measured/);
});

test('the architecture comparison decision names the viable alternatives from the record', () => {
  const document = decisionDocument(recorded('architecture-comparison'));
  assert.equal(document.status, 'Accepted');
  assert.match(document.markdown, /Provider select, Riverpod select and BlocSelector/);
  assert.match(document.markdown, /Experimentally observed \(debug-mode widget tests, not frame times\)/);
  assert.match(document.markdown, /Frame, layout and paint cost: Not measured in this record/);
});

test('a not-executed record stays Proposed and does not claim measurements', () => {
  const record = structuredClone(recorded('state-ownership'));
  record.run = { ...record.run, status: 'not-executed', reason: 'Flutter SDK not found on PATH.', tests: [], reproduce: ['node scripts/run.mjs --lab state-ownership'] };
  record.traces = {};
  record.analysis = {
    conclusion: { class: 'insufficient-environment', viable: [], text: 'No alternative was executed. Run the experiment where Flutter is available before drawing a conclusion.' },
    outcomes: Object.fromEntries(record.experiment.variants.map(variant => [variant.id, { class: variant.id === record.experiment.baseline ? 'reference' : 'insufficient-environment', reasons: [] }])),
  };
  const document = decisionDocument(record);
  assert.equal(document.status, 'Proposed');
  assert.match(document.markdown, /Not established/);
  assert.match(document.markdown, /Build counts: Not measured/);
  assert.doesNotMatch(document.markdown, /fell from \d+ to \d+/);
});
