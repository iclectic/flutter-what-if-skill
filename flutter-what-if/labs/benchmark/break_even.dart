// Break-even benchmark for the catalogue lookup strategies. Compile it ahead of
// time (`dart compile exe`) and run it; it prints one JSON document.
//
// Each batch is one edit followed by k lookups of seeded random ids. Samples
// alternate the order of the two strategies so drift in machine state does
// not systematically favour either.

import 'dart:convert';
import 'dart:io';

import '../lib/break_even/indexed_catalogue.dart';
import '../lib/break_even/product.dart';
import '../lib/break_even/scan_catalogue.dart';

class Xorshift32 {
  Xorshift32(int seed) : _state = (seed & 0xFFFFFFFF) == 0 ? 0x9E3779B9 : seed & 0xFFFFFFFF;

  int _state;

  int next(int max) {
    var x = _state;
    x = (x ^ (x << 13)) & 0xFFFFFFFF;
    x ^= x >> 17;
    x = (x ^ (x << 5)) & 0xFFFFFFFF;
    _state = x;
    return x % max;
  }
}

List<int> parseList(String value) => [for (final part in value.split(',')) int.parse(part.trim())];

Map<String, String> parseArgs(List<String> args) {
  final options = <String, String>{};
  for (var i = 0; i + 1 < args.length; i += 2) {
    if (!args[i].startsWith('--')) throw ArgumentError('Unexpected ${args[i]}');
    options[args[i].substring(2)] = args[i + 1];
  }
  return options;
}

/// Runs [batches] batches against [catalogue] and returns elapsed
/// microseconds and a checksum that keeps the work observable.
(double, int) runBatches(Catalogue catalogue, List<int> edits, List<int> lookups, int k, int batches) {
  var checksum = 0;
  final watch = Stopwatch()..start();
  for (var b = 0; b < batches; b++) {
    final target = edits[b % edits.length];
    catalogue.replace(Product(target, 'Edited', b));
    final base = (b % edits.length) * k;
    for (var j = 0; j < k; j++) {
      checksum = (checksum + catalogue.find(lookups[base + j])!.price) & 0x3FFFFFFF;
    }
  }
  watch.stop();
  return (watch.elapsedTicks * 1e6 / watch.frequency, checksum);
}

void main(List<String> args) {
  final options = parseArgs(args);
  final sizes = parseList(options['sizes'] ?? '4,16,64,256,1024,4096');
  final ks = parseList(options['lookups'] ?? '1,4,16');
  final samples = int.parse(options['samples'] ?? '21');
  final seed = int.parse(options['seed'] ?? '1');
  final minSampleUs = double.parse(options['min-sample-us'] ?? '2000');
  final results = <Map<String, Object?>>[];

  for (final k in ks) {
    for (final n in sizes) {
      final random = Xorshift32(seed ^ (n * 31 + k));
      const pool = 512;
      final edits = [for (var i = 0; i < pool; i++) random.next(n)];
      final lookups = [for (var i = 0; i < pool * k; i++) random.next(n)];
      List<Product> products() => [for (var i = 0; i < n; i++) Product(i, 'Product $i', 100 + i)];
      final reference = ScanCatalogue(products());
      final candidate = IndexedCatalogue(products());

      // Calibrate the number of batches per sample on the reference, then
      // warm both implementations up with the same amount of work.
      var batches = 1;
      while (runBatches(ScanCatalogue(products()), edits, lookups, k, batches).$1 < minSampleUs && batches < 1 << 24) {
        batches *= 2;
      }
      runBatches(reference, edits, lookups, k, batches);
      runBatches(candidate, edits, lookups, k, batches);

      final referenceUs = <double>[];
      final candidateUs = <double>[];
      var checksumsEqual = true;
      for (var s = 0; s < samples; s++) {
        final freshReference = ScanCatalogue(products());
        final freshCandidate = IndexedCatalogue(products());
        late (double, int) r;
        late (double, int) c;
        if (s.isEven) {
          r = runBatches(freshReference, edits, lookups, k, batches);
          c = runBatches(freshCandidate, edits, lookups, k, batches);
        } else {
          c = runBatches(freshCandidate, edits, lookups, k, batches);
          r = runBatches(freshReference, edits, lookups, k, batches);
        }
        referenceUs.add(r.$1 / batches);
        candidateUs.add(c.$1 / batches);
        checksumsEqual &= r.$2 == c.$2;
      }
      results.add({
        'n': n,
        'lookups': k,
        'batchesPerSample': batches,
        'reference': referenceUs,
        'candidate': candidateUs,
        'checksumsEqual': checksumsEqual,
      });
      stderr.writeln('k=$k n=$n batches=$batches');
    }
  }

  stdout.writeln(jsonEncode({
    'schema': 'what-if/benchmark-raw@1',
    'unit': 'µs per batch',
    'dart': Platform.version,
    'os': '${Platform.operatingSystem} ${Platform.operatingSystemVersion}',
    'processors': Platform.numberOfProcessors,
    'mode': 'aot',
    'samples': samples,
    'seed': seed,
    'results': results,
  }));
}
