// 32-bit xorshift, identical to SeededRandom in probe/lib/src/search.dart so
// that seeds recorded in evidence reproduce the same schedules in both runtimes.
export class SeededRandom {
  constructor(seed) {
    const state = Number(BigInt.asUintN(32, BigInt(seed)));
    this.state = state === 0 ? 0x9E3779B9 : state;
  }

  nextUint32() {
    let x = this.state;
    x = (x ^ (x << 13)) >>> 0;
    x = (x ^ (x >>> 17)) >>> 0;
    x = (x ^ (x << 5)) >>> 0;
    this.state = x;
    return x;
  }

  nextInt(max) {
    if (!(max > 0)) throw new RangeError(`max must be positive: ${max}`);
    return this.nextUint32() % max;
  }

  pick(values) {
    if (!values.length) throw new RangeError('pick() needs a non-empty list');
    return values[this.nextInt(values.length)];
  }
}
