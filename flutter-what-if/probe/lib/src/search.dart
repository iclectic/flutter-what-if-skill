import 'dart:math' as math;

/// A 32-bit xorshift generator with an explicit, portable algorithm.
///
/// `dart:math` Random does not promise the same sequence across SDK
/// releases, so recorded seeds would not be reproducible with it. The engine's
/// JavaScript implementation uses the same algorithm.
class SeededRandom {
  SeededRandom(int seed) : _state = (seed & 0xFFFFFFFF) == 0 ? 0x9E3779B9 : seed & 0xFFFFFFFF;

  int _state;

  int nextUint32() {
    var x = _state;
    x = (x ^ (x << 13)) & 0xFFFFFFFF;
    x ^= x >> 17;
    x = (x ^ (x << 5)) & 0xFFFFFFFF;
    return _state = x;
  }

  /// A value in `[0, max)`. Modulo bias is negligible for the small ranges
  /// used by workload generators and is accepted for portability.
  int nextInt(int max) {
    if (max <= 0) throw RangeError.value(max, 'max');
    return nextUint32() % max;
  }

  T pick<T>(List<T> values) => values[nextInt(values.length)];
}

class MinimisationResult<T> {
  const MinimisationResult(this.sequence, this.tests, this.oneMinimal);

  final List<T> sequence;

  /// Number of candidate executions made while minimising.
  final int tests;

  /// True when removing any single element was tested and made the failure
  /// disappear. This is local minimality, not the smallest possible input.
  final bool oneMinimal;
}

/// Delta debugging (Zeller and Hildebrandt's ddmin) over a failing sequence.
Future<MinimisationResult<T>> minimise<T>(
  List<T> failing,
  Future<bool> Function(List<T> candidate) fails, {
  int budget = 400,
}) async {
  var tests = 0;
  Future<bool> check(List<T> candidate) async {
    tests++;
    return fails(candidate);
  }

  var current = List<T>.of(failing);
  if (current.isNotEmpty && await check(<T>[])) {
    return MinimisationResult<T>(<T>[], tests, true);
  }
  var granularity = 2;
  while (current.length >= 2) {
    if (tests >= budget) return MinimisationResult<T>(current, tests, false);
    final size = (current.length / granularity).ceil();
    final chunks = <List<T>>[
      for (var i = 0; i < current.length; i += size)
        current.sublist(i, math.min(i + size, current.length)),
    ];
    var reduced = false;
    for (final chunk in chunks) {
      if (chunk.length < current.length && await check(chunk)) {
        current = chunk;
        granularity = 2;
        reduced = true;
        break;
      }
    }
    if (!reduced) {
      for (var index = 0; index < chunks.length; index++) {
        final complement = <T>[
          for (var other = 0; other < chunks.length; other++)
            if (other != index) ...chunks[other],
        ];
        if (complement.length < current.length && await check(complement)) {
          current = complement;
          granularity = math.max(granularity - 1, 2);
          reduced = true;
          break;
        }
      }
    }
    if (!reduced) {
      if (granularity >= current.length) {
        return MinimisationResult<T>(current, tests, true);
      }
      granularity = math.min(granularity * 2, current.length);
    }
  }
  return MinimisationResult<T>(current, tests, true);
}

class SearchResult<T> {
  SearchResult({
    required this.seed,
    required this.explored,
    required this.budget,
    this.original,
    this.foundAt,
    this.failure,
    this.minimal,
  });

  final int seed;
  final int explored;
  final int budget;
  final List<T>? original;
  final int? foundAt;
  final String? failure;
  final MinimisationResult<T>? minimal;

  bool get found => original != null;
}

/// Explores boundary cases first, then seeded random sequences, and stops at
/// the first sequence for which [diverges] reports a failure. The failing
/// sequence is minimised while preserving the same failure description.
Future<SearchResult<T>> searchCounterexample<T>({
  required int seed,
  required int budget,
  required List<T> Function(SeededRandom random) generate,
  required Future<String?> Function(List<T> sequence) diverges,
  List<List<T>> boundary = const [],
  int minimiseBudget = 400,
}) async {
  final random = SeededRandom(seed);
  var explored = 0;
  Iterable<List<T>> candidates() sync* {
    yield* boundary;
    while (true) {
      yield generate(random);
    }
  }

  for (final candidate in candidates()) {
    if (explored >= budget) break;
    explored++;
    final failure = await diverges(candidate);
    if (failure == null) continue;
    final minimal = await minimise<T>(
      candidate,
      (sequence) async => await diverges(sequence) == failure,
      budget: minimiseBudget,
    );
    return SearchResult<T>(
      seed: seed,
      explored: explored,
      budget: budget,
      original: candidate,
      foundAt: explored,
      failure: failure,
      minimal: minimal,
    );
  }
  return SearchResult<T>(seed: seed, explored: explored, budget: budget);
}
