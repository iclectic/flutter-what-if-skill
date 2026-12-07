// Typed generators and shrinking, identical to probe/lib/src/generate.dart so
// a recorded seed reproduces the same values in both runtimes.
import { SeededRandom } from './random.mjs';

export function intBetween(random, min, max) {
  if (max < min) throw new RangeError('max < min');
  return min + random.nextInt(max - min + 1);
}

export function boolFlag(random) {
  return random.nextInt(2) === 1;
}

export function asciiFrom(random, alphabet, { minLength = 0, maxLength = 8 } = {}) {
  if (!alphabet) throw new Error('alphabet is empty');
  const length = intBetween(random, minLength, maxLength);
  let out = '';
  for (let i = 0; i < length; i++) out += alphabet[random.nextInt(alphabet.length)];
  return out;
}

export function shrinkInt(value, { min, max }) {
  const seen = new Set([value]);
  const out = [];
  const add = candidate => {
    if (candidate < min || candidate > max || seen.has(candidate)) return;
    seen.add(candidate);
    out.push(candidate);
  };
  const simpler = candidate => Math.abs(candidate) <= Math.abs(value);
  add(0);
  if (simpler(min)) add(min);
  add(1);
  add(-1);
  let current = value;
  while (true) {
    const next = current > 0 ? Math.floor(current / 2) : Math.ceil(current / 2);
    if (next === current) break;
    add(next);
    current = next;
  }
  if (value > 0) add(value - 1);
  if (value < 0) add(value + 1);
  return out;
}

export async function shrinkValue(failing, fails, shrink, { budget = 400 } = {}) {
  let tests = 0;
  let current = failing;
  let reduced = true;
  while (reduced && tests < budget) {
    reduced = false;
    for (const candidate of shrink(current)) {
      if (tests >= budget) break;
      tests++;
      if (await fails(candidate)) {
        current = candidate;
        reduced = true;
        break;
      }
    }
  }
  let oneMinimal = !reduced;
  if (oneMinimal && tests < budget) {
    for (const candidate of shrink(current)) {
      if (tests >= budget) {
        oneMinimal = false;
        break;
      }
      tests++;
      if (await fails(candidate)) {
        oneMinimal = false;
        break;
      }
    }
  }
  return { sequence: [current], value: current, tests, oneMinimal };
}

export async function searchProperty({
  seed, budget, generate, property, boundary = [], shrink, shrinkBudget = 400,
}) {
  const random = new SeededRandom(seed);
  let explored = 0;
  function* candidates() {
    yield* boundary;
    while (true) yield generate(random);
  }
  for (const candidate of candidates()) {
    if (explored >= budget) break;
    explored++;
    const failure = await property(candidate);
    if (failure == null) continue;
    const minimal = await shrinkValue(
      candidate,
      async value => await property(value) === failure,
      shrink,
      { budget: shrinkBudget },
    );
    return { found: true, seed, explored, budget, original: candidate, failure, minimal };
  }
  return { found: false, seed, explored, budget, original: null, failure: null, minimal: null };
}
