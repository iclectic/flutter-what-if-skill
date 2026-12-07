import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:what_if_labs/architecture_comparison/variants.dart';
import 'package:what_if_probe/what_if_probe.dart';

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
    app: wrap(variants[variant]!()),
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
            const {'CartBadge', 'BadgeIcon'}.contains(e['label']))
          '${e['label']}:${e['cause']}',
    ];

void main() {
  for (final variant in variants.keys) {
    testWidgets('workload standard runs against $variant', (tester) async {
      final trace = await run(tester, variant);
      expect(steps(trace), hasLength(8));
    });
  }

  testWidgets(
      '[claim:provider-watch-rebuilds-on-any-notification] a Provider watch '
      'rebuilds the badge for coupon and gift-wrap changes', (tester) async {
    final trace = await run(tester, 'provider-watch');
    expect(badgeBuilds(steps(trace)[3]), ['CartBadge:scheduled', 'BadgeIcon:parent']);
    expect(badgeBuilds(steps(trace)[5]), ['CartBadge:scheduled', 'BadgeIcon:parent']);
  });

  testWidgets(
      '[claim:provider-select-filters-notifications] Provider select skips '
      'rebuilds when the count is unchanged', (tester) async {
    final trace = await run(tester, 'provider-select');
    expect(badgeBuilds(steps(trace)[3]), isEmpty);
    expect(badgeBuilds(steps(trace)[5]), isEmpty);
    expect(badgeBuilds(steps(trace)[1]), ['CartBadge:scheduled', 'BadgeIcon:parent']);
  });

  testWidgets(
      '[claim:riverpod-watch-rebuilds-on-any-state] ref.watch rebuilds the '
      'badge whenever CartData is replaced', (tester) async {
    final trace = await run(tester, 'riverpod-watch');
    expect(badgeBuilds(steps(trace)[3]), ['CartBadge:scheduled', 'BadgeIcon:parent']);
    expect(badgeBuilds(steps(trace)[5]), ['CartBadge:scheduled', 'BadgeIcon:parent']);
  });

  testWidgets(
      '[claim:riverpod-select-filters] ref.watch(provider.select) rebuilds '
      'only when the selected count changes', (tester) async {
    final trace = await run(tester, 'riverpod-select');
    expect(badgeBuilds(steps(trace)[3]), isEmpty);
    expect(badgeBuilds(steps(trace)[5]), isEmpty);
    expect(badgeBuilds(steps(trace)[1]), ['CartBadge:scheduled', 'BadgeIcon:parent']);
  });

  testWidgets(
      '[claim:bloc-builder-rebuilds-on-any-emit] BlocBuilder rebuilds the '
      'badge for every Cubit emit', (tester) async {
    final trace = await run(tester, 'bloc-builder');
    expect(badgeBuilds(steps(trace)[3]), ['CartBadge:scheduled', 'BadgeIcon:parent']);
    expect(badgeBuilds(steps(trace)[5]), ['CartBadge:scheduled', 'BadgeIcon:parent']);
  });

  testWidgets(
      '[claim:bloc-selector-filters] BlocSelector rebuilds only when the '
      'selected count changes', (tester) async {
    final trace = await run(tester, 'bloc-selector');
    expect(badgeBuilds(steps(trace)[3]), isEmpty);
    expect(badgeBuilds(steps(trace)[5]), isEmpty);
    expect(badgeBuilds(steps(trace)[1]), ['CartBadge:scheduled', 'BadgeIcon:parent']);
  });
}
