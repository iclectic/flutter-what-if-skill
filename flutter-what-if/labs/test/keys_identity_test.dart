import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:what_if_labs/keys_identity/variants.dart';
import 'package:what_if_probe/what_if_probe.dart';

/// Remembers what the previous step displayed so each structural change can be
/// checked on its own: it may remove tasks, but it must not change which of
/// the remaining tasks are expanded.
class ExpansionOracle {
  Set<String> previouslyExpanded = {};
  bool userToggled = false;
}

Future<void> tap(WidgetTester tester, Finder finder) async {
  await tester.tap(finder);
  await tester.pump();
}

List<Interaction> standardWorkload(ExpansionOracle oracle) {
  Interaction structural(String id, String label) =>
      Interaction(id, label, (t) => tap(t, find.byKey(ValueKey<String>(id))));
  return [
    Interaction('expand', 'Expand “Write report”', (t) async {
      oracle.userToggled = true;
      await tap(t, find.text('Write report'));
    }),
    structural('add-top', 'Add a task to the top'),
    structural('refresh', 'Refresh with reloaded tasks'),
    structural('reverse', 'Reverse the order'),
    structural('remove-first', 'Remove the first task'),
  ];
}

Map<String, Object?> observe(ExpansionOracle oracle) {
  final visible = visibleText();
  final details = visible
      .map(RegExp(r'^Details: (.*)$').firstMatch)
      .whereType<RegExpMatch>()
      .map((m) => m.group(1)!)
      .toList();
  final titles = visible.toSet();
  final expected = oracle.previouslyExpanded.where(titles.contains).toSet();
  final toggled = oracle.userToggled;
  oracle
    ..userToggled = false
    ..previouslyExpanded = details.toSet();
  return {
    'visible': visible,
    'expanded': details,
    'expansionFollowsTask': toggled ? null : (details.toSet().containsAll(expected) && expected.containsAll(details)),
  };
}

Future<Map<String, Object?>> run(WidgetTester tester, String variant) async {
  final oracle = ExpansionOracle();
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

Object? observed(Map<String, Object?> trace, int step, String key) =>
    (steps(trace)[step]['observations']! as Map<String, Object?>)[key];

int created(Map<String, Object?> trace, int step) => (steps(trace)[step]['events']! as List<Object?>)
    .cast<Map<String, Object?>>()
    .where((e) => e['type'] == 'lifecycle' && e['event'] == 'initState')
    .length;

void main() {
  for (final variant in variants.keys) {
    testWidgets('workload standard runs against $variant', (tester) async {
      final trace = await run(tester, variant);
      expect(steps(trace), hasLength(7));
    });
  }

  testWidgets('[claim:position-matching-moves-state] without keys, inserting '
      'above an expanded row moves its state to the task now at its position',
      (tester) async {
    final trace = await run(tester, 'unkeyed');
    expect(observed(trace, 1, 'expanded'), ['Write report']);
    expect(observed(trace, 2, 'expanded'), ['Buy milk']);
  });

  testWidgets('[claim:value-key-preserves-identity] a ValueKey of a stable id '
      'keeps the state with its task across insertion, reload and reordering',
      (tester) async {
    final trace = await run(tester, 'value-key');
    for (var step = 2; step <= 5; step++) {
      expect(observed(trace, step, 'expanded'), ['Write report'], reason: 'step $step');
    }
    expect(created(trace, 3), 0);
  });

  testWidgets('[claim:object-key-resets-on-reload] an ObjectKey treats '
      'reloaded instances as new tasks and recreates every row State',
      (tester) async {
    final trace = await run(tester, 'object-key');
    expect(observed(trace, 2, 'expanded'), ['Write report']);
    expect(created(trace, 3), 4);
    expect(observed(trace, 3, 'expanded'), isEmpty);
  });

  testWidgets('[claim:unique-key-recreates-state] a UniqueKey created in build '
      'recreates every row State whenever the list rebuilds', (tester) async {
    final trace = await run(tester, 'unique-key');
    expect(created(trace, 2), 4);
    expect(observed(trace, 2, 'expanded'), isEmpty);
  });

  testWidgets('[claim:index-key-equals-position] a key derived from the index '
      'matches rows by position, as no key does', (tester) async {
    final trace = await run(tester, 'index-key');
    expect(observed(trace, 2, 'expanded'), ['Buy milk']);
  });
}
