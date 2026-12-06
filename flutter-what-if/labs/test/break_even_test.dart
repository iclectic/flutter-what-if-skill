import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:what_if_labs/break_even/product.dart';
import 'package:what_if_labs/break_even/variants.dart';
import 'package:what_if_probe/what_if_probe.dart';

List<Product> catalogue() => [for (var i = 0; i < 8; i++) Product(i, 'Product $i', 100 + i)];

Future<Map<String, Object?>> run(WidgetTester tester, String variant) async {
  final key = GlobalKey<PriceLookupState>();
  Interaction act(String id, String label, void Function(PriceLookupState state) change) =>
      Interaction(id, label, (t) async {
        change(key.currentState!);
        await t.pump();
      });
  final trace = await runWorkload(
    tester,
    experiment: experimentId,
    variant: variant,
    workload: 'standard',
    app: host(variants[variant]!(catalogue()), key),
    interactions: [
      act('look-up', 'Look up product 3', (s) => s.lookUp(3)),
      act('reprice', 'Change the price of product 3', (s) => s.reprice(3, 250)),
      act('look-up', 'Look up product 7', (s) => s.lookUp(7)),
      act('look-up', 'Look up a missing id', (s) => s.lookUp(99)),
      act('add', 'Add product 8', (s) => s.add(const Product(8, 'Product 8', 180))),
      act('look-up', 'Look up product 8', (s) => s.lookUp(8)),
      act('look-up', 'Look up product 3 again', (s) => s.lookUp(3)),
    ],
    observe: (_) => {'visible': visibleText()},
  );
  writeTrace(trace);
  return trace;
}

void main() {
  for (final variant in variants.keys) {
    testWidgets('workload standard runs against $variant', (tester) async {
      await run(tester, variant);
    });
  }

  test('[claim:index-matches-scan-for-unique-ids] both catalogues return the '
      'same product for every id when ids are unique', () {
    final products = catalogue();
    final scan = variants['list-scan']!(products);
    final index = variants['map-index']!(products);
    for (var id = -1; id <= 9; id++) {
      expect(identical(scan.find(id), index.find(id)), isTrue, reason: 'id $id');
    }
  });
}
