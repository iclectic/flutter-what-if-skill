import 'search.dart';

/// Inclusive integer in `[min, max]`, portable with the Node generator.
int intBetween(SeededRandom random, int min, int max) {
  if (max < min) throw RangeError('max < min');
  return min + random.nextInt(max - min + 1);
}

/// `true` or `false` with equal probability.
bool boolFlag(SeededRandom random) => random.nextInt(2) == 1;

/// A string of length in `[minLength, maxLength]` drawn from [alphabet].
String asciiFrom(SeededRandom random, String alphabet,
    {int minLength = 0, int maxLength = 8}) {
  if (alphabet.isEmpty) throw ArgumentError('alphabet is empty');
  final length = intBetween(random, minLength, maxLength);
  return String.fromCharCodes([
    for (var i = 0; i < length; i++)
      alphabet.codeUnitAt(random.nextInt(alphabet.length)),
  ]);
}

/// Integers that are simpler than [value] while staying in `[min, max]`.
///
/// Order is fixed so Dart and Node try the same candidates: 0, the bounds,
/// then halves towards zero, then neighbours.
List<int> shrinkInt(int value, {required int min, required int max}) {
  final seen = <int>{value};
  final out = <int>[];
  void add(int candidate) {
    if (candidate < min || candidate > max || !seen.add(candidate)) return;
    out.add(candidate);
  }

  bool simpler(int candidate) => candidate.abs() <= value.abs();
  add(0);
  if (simpler(min)) add(min);
  add(1);
  add(-1);
  var current = value;
  while (true) {
    final next = current ~/ 2;
    if (next == current) break;
    add(next);
    current = next;
  }
  if (value > 0) add(value - 1);
  if (value < 0) add(value + 1);
  return out;
}

class PropertyResult<T> {
  PropertyResult({
    required this.seed,
    required this.explored,
    required this.budget,
    this.original,
    this.failure,
    this.minimal,
  });

  final int seed;
  final int explored;
  final int budget;
  final T? original;
  final String? failure;
  final MinimisationResult<T>? minimal;

  bool get found => original != null;
}

/// Tries [boundary] values first, then seeded draws from [generate], until
/// [property] returns a failure description. The failing value is then
/// shrunk with [shrink] while that description stays the same.
Future<PropertyResult<T>> searchProperty<T>({
  required int seed,
  required int budget,
  required T Function(SeededRandom random) generate,
  required Future<String?> Function(T value) property,
  List<T> boundary = const [],
  required List<T> Function(T value) shrink,
  int shrinkBudget = 400,
}) async {
  final random = SeededRandom(seed);
  var explored = 0;
  Iterable<T> candidates() sync* {
    yield* boundary;
    while (true) {
      yield generate(random);
    }
  }

  for (final candidate in candidates()) {
    if (explored >= budget) break;
    explored++;
    final failure = await property(candidate);
    if (failure == null) continue;
    final minimal = await shrinkValue<T>(
      candidate,
      (value) async => await property(value) == failure,
      shrink,
      budget: shrinkBudget,
    );
    return PropertyResult<T>(
      seed: seed,
      explored: explored,
      budget: budget,
      original: candidate,
      failure: failure,
      minimal: minimal,
    );
  }
  return PropertyResult<T>(seed: seed, explored: explored, budget: budget);
}

/// Greedy shrinking: at each step, take the first candidate from [shrink]
/// that still fails. Stops when none of the candidates fail, or [budget]
/// checks have been made.
Future<MinimisationResult<T>> shrinkValue<T>(
  T failing,
  Future<bool> Function(T candidate) fails,
  List<T> Function(T value) shrink, {
  int budget = 400,
}) async {
  var tests = 0;
  var current = failing;
  var reduced = true;
  while (reduced && tests < budget) {
    reduced = false;
    for (final candidate in shrink(current)) {
      if (tests >= budget) break;
      tests++;
      if (await fails(candidate)) {
        current = candidate;
        reduced = true;
        break;
      }
    }
  }
  var oneMinimal = !reduced;
  if (oneMinimal && tests < budget) {
    for (final candidate in shrink(current)) {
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
  return MinimisationResult<T>(<T>[current], tests, oneMinimal);
}
