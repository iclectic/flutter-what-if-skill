import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:what_if_labs/provider_subscription/variants.dart';
import 'package:what_if_probe/what_if_probe.dart';

/// The workload's own count of items in the cart, used as the oracle for the
/// "badge matches the cart" property.
class CartOracle {
  int items = 0;
}

Future<void> tap(WidgetTester tester, String key) async {
  await tester.tap(find.byKey(ValueKey<String>(key)));
  await tester.pump();
}

List<Interaction> standardWorkload(CartOracle oracle) {
  Interaction add() => Interaction('add-item', 'Add an item', (t) async {
        oracle.items++;
        await tap(t, 'add-item');
      });
  return [
    add(),
    add(),
    Interaction('apply-coupon', 'Apply a coupon', (t) => tap(t, 'apply-coupon')),
    add(),
    Interaction('gift-wrap', 'Turn gift wrap on', (t) => tap(t, 'gift-wrap')),
    Interaction('remove-item', 'Remove the last item', (t) async {
      oracle.items--;
      await tap(t, 'remove-item');
    }),
  ];
}

Map<String, Object?> observe(CartOracle oracle) {
  final visible = visibleText();
  final badge = visible
      .map(RegExp(r'^Cart: (\d+)$').firstMatch)
      .whereType<RegExpMatch>()
      .map((m) => int.parse(m.group(1)!))
      .firstOrNull;
  return {
    'visible': visible,
    'badgeCount': badge,
    'badgeMatchesCart': badge == oracle.items,
  };
}

Future<Map<String, Object?>> run(WidgetTester tester, String variant) async {
  final oracle = CartOracle();
  final trace = await runWorkload(
    tester,
    experiment: experimentId,
    variant: variant,
    workload: 'standard',
    app: host(variants[variant]!()),
    interactions: standardWorkload(oracle),
    observe: (_) => observe(oracle),
  );
  writeTrace(trace);
  return trace;
}

List<Map<String, Object?>> steps(Map<String, Object?> trace) =>
    (trace['steps']! as List<Object?>).cast<Map<String, Object?>>();

List<String> badgeBuilds(Map<String, Object?> step) => [
      for (final e in (step['events']! as List<Object?>).cast<Map<String, Object?>>())
        if (e['type'] == 'build' &&
            const {'CartBadge', 'BadgeText', 'BadgeIcon'}.contains(e['label']))
          '${e['label']}:${e['cause']}',
    ];

Object? observed(Map<String, Object?> step, String key) =>
    (step['observations']! as Map<String, Object?>)[key];

void main() {
  for (final variant in variants.keys) {
    testWidgets('workload standard runs against $variant', (tester) async {
      final trace = await run(tester, variant);
      expect(steps(trace), hasLength(8));
    });
  }

  testWidgets('[claim:watch-rebuilds-on-any-notification] a widget that '
      'watches the model rebuilds for changes it does not display',
      (tester) async {
    final trace = await run(tester, 'watch-all');
    expect(badgeBuilds(steps(trace)[3]), ['CartBadge:scheduled', 'BadgeIcon:parent']);
  });

  testWidgets('[claim:select-filters-notifications] select rebuilds only when '
      'the selected value changes', (tester) async {
    final trace = await run(tester, 'select-count');
    expect(badgeBuilds(steps(trace)[3]), isEmpty);
    expect(badgeBuilds(steps(trace)[1]), ['CartBadge:scheduled', 'BadgeIcon:parent']);
  });

  testWidgets('[claim:mutable-selection-is-stale] selecting a list that is '
      'mutated in place never reports a change', (tester) async {
    final trace = await run(tester, 'select-mutable-list');
    expect(badgeBuilds(steps(trace)[1]), isEmpty);
    expect(observed(steps(trace)[1], 'badgeCount'), 0);
    expect(observed(steps(trace)[1], 'badgeMatchesCart'), isFalse);
  });

  testWidgets('[claim:copy-on-write-restores-select] replacing the list makes '
      'the selected value change', (tester) async {
    final trace = await run(tester, 'select-immutable-list');
    expect(badgeBuilds(steps(trace)[1]), ['CartBadge:scheduled', 'BadgeIcon:parent']);
    expect(badgeBuilds(steps(trace)[3]), isEmpty);
  });

  testWidgets('[claim:consumer-child-is-reused] Consumer rebuilds its builder '
      'and reuses the child it was given', (tester) async {
    final trace = await run(tester, 'consumer-child');
    expect(badgeBuilds(steps(trace)[3]), ['BadgeText:scheduled']);
  });
}
