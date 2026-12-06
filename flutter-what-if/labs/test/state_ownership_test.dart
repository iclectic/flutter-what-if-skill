import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:what_if_labs/state_ownership/variants.dart';
import 'package:what_if_probe/what_if_probe.dart';

/// The workload's own record of what the user has done. It is the oracle for
/// the "progress matches the user's actions" property contract.
class SessionModel {
  int pagesAdded = 0;
  bool progressVisible = true;
}

Future<void> tap(WidgetTester tester, String key) async {
  await tester.tap(find.byKey(ValueKey<String>(key)));
  await tester.pump();
}

List<Interaction> standardWorkload(SessionModel model) {
  Interaction addPage() => Interaction('add-page', 'Tap “+1 page”', (t) async {
        model.pagesAdded++;
        await tap(t, 'add-page');
      });
  return [
    addPage(),
    addPage(),
    addPage(),
    Interaction('toggle-compact', 'Toggle compact header', (t) => tap(t, 'toggle-compact')),
    Interaction('show-notes', 'Switch to the Notes tab', (t) async {
      model.progressVisible = false;
      await tap(t, 'tab-notes');
    }),
    Interaction('show-progress', 'Switch back to Progress', (t) async {
      model.progressVisible = true;
      await tap(t, 'tab-progress');
    }),
    addPage(),
  ];
}

Map<String, Object?> observe(SessionModel model) {
  final visible = visibleText();
  final shown = visible
      .map(RegExp(r'^Pages read: (\d+)$').firstMatch)
      .whereType<RegExpMatch>()
      .map((m) => int.parse(m.group(1)!))
      .firstOrNull;
  return {
    'visible': visible,
    'pagesShown': shown,
    'progressMatchesActions':
        model.progressVisible ? shown == model.pagesAdded : null,
  };
}

Future<Map<String, Object?>> run(WidgetTester tester, String variant) async {
  final model = SessionModel();
  final trace = await runWorkload(
    tester,
    experiment: experimentId,
    variant: variant,
    workload: 'standard',
    app: host(variants[variant]!()),
    interactions: standardWorkload(model),
    observe: (_) => observe(model),
  );
  writeTrace(trace);
  return trace;
}

List<Map<String, Object?>> steps(Map<String, Object?> trace) =>
    (trace['steps']! as List<Object?>).cast<Map<String, Object?>>();

Iterable<Map<String, Object?>> builds(Map<String, Object?> step) =>
    (step['events']! as List<Object?>)
        .cast<Map<String, Object?>>()
        .where((e) => e['type'] == 'build');

List<String> buildLabels(Map<String, Object?> step) =>
    [for (final e in builds(step)) '${e['label']}:${e['cause']}'];

void main() {
  final traces = <String, Map<String, Object?>>{};

  for (final variant in variants.keys) {
    testWidgets('workload standard runs against $variant', (tester) async {
      traces[variant] = await run(tester, variant);
      expect(steps(traces[variant]!), hasLength(9));
    });
  }

  testWidgets('[claim:owner-set-state-schedules-owner] setState schedules the '
      'owning State and parents update children with new configurations',
      (tester) async {
    final trace = await run(tester, 'parent-set-state');
    expect(buildLabels(steps(trace)[1]), [
      'SessionScreen:scheduled',
      'Header:parent',
      'PagesPanel:parent',
      'ActivityFeed:parent',
    ]);
  });

  testWidgets('[claim:child-owned-narrows-scope] a child-owned setState '
      'rebuilds only the child', (tester) async {
    final trace = await run(tester, 'child-owned');
    expect(buildLabels(steps(trace)[1]), ['PagesPanel:scheduled']);
  });

  testWidgets('[claim:removal-disposes-state] removing the child disposes its '
      'State and reinsertion creates a fresh State', (tester) async {
    final trace = await run(tester, 'child-owned');
    List<Map<String, Object?>> lifecycle(int index) =>
        (steps(trace)[index]['events']! as List<Object?>)
            .cast<Map<String, Object?>>()
            .where((e) => e['type'] == 'lifecycle' && e['label'] == 'PagesPanel')
            .toList();
    final disposed = lifecycle(5).single;
    final created = lifecycle(6).single;
    expect(disposed['event'], 'dispose');
    expect(created['event'], 'initState');
    expect(created['state'], isNot(disposed['state']));
    final observations = steps(trace)[6]['observations']! as Map<String, Object?>;
    expect(observations['pagesShown'], 0);
  });

  testWidgets('[claim:listenable-builder-narrows-scope] a ValueNotifier update '
      'rebuilds only the ValueListenableBuilder subtree', (tester) async {
    final trace = await run(tester, 'parent-notifier');
    expect(buildLabels(steps(trace)[1]), ['PagesText:scheduled']);
    final reinserted = buildLabels(steps(trace)[6]);
    expect(reinserted, containsAll(['PagesPanel:initial', 'PagesText:initial']));
    final observations = steps(trace)[6]['observations']! as Map<String, Object?>;
    expect(observations['pagesShown'], 3);
  });

  testWidgets('[claim:identical-instance-skips-update] an identical child '
      'widget instance is not rebuilt by its parent', (tester) async {
    final trace = await run(tester, 'stable-sibling');
    expect(buildLabels(steps(trace)[1]), [
      'SessionScreen:scheduled',
      'Header:parent',
      'PagesPanel:parent',
    ]);
  });
}
