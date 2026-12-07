import assert from 'node:assert/strict';
import { test } from 'node:test';
import { join } from 'node:path';
import { skillRoot } from '../helpers.mjs';

const { SeededRandom } = await import(join(skillRoot, 'experiment-engine/random.mjs'));
const { intBetween, boolFlag, asciiFrom, shrinkInt, shrinkValue, searchProperty } =
  await import(join(skillRoot, 'experiment-engine/generate.mjs'));

test('typed generators match the Dart probe for seed 42', () => {
  const random = new SeededRandom(42);
  assert.deepEqual(Array.from({ length: 5 }, () => intBetween(random, 1, 10)), [3, 9, 10, 7, 7]);
  const bits = new SeededRandom(42);
  assert.deepEqual(Array.from({ length: 4 }, () => boolFlag(bits)), [false, false, true, false]);
  const letters = new SeededRandom(42);
  assert.equal(asciiFrom(letters, 'ab', { minLength: 2, maxLength: 2 }).length, 2);
  assert.match(asciiFrom(new SeededRandom(42), 'ab', { minLength: 2, maxLength: 2 }), /^[ab]{2}$/);
  assert.deepEqual(shrinkInt(10, { min: 0, max: 20 }), [0, 1, 5, 2, 9]);
});

test('searchProperty shrinks a failing integer toward the boundary', async () => {
  const result = await searchProperty({
    seed: 3,
    budget: 80,
    generate: random => intBetween(random, 0, 40),
    property: async value => value >= 17 ? 'at-least-17' : null,
    shrink: value => shrinkInt(value, { min: 0, max: 40 }),
    boundary: [0, 1],
  });
  assert.equal(result.found, true);
  assert.equal(result.minimal.value, 17);
  assert.equal(result.minimal.oneMinimal, true);
});

test('shrinkValue keeps a 1-minimal integer', async () => {
  const result = await shrinkValue(20, async value => value >= 7, value => shrinkInt(value, { min: 0, max: 40 }));
  assert.equal(result.value, 7);
  assert.equal(result.oneMinimal, true);
});
