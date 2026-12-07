import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:what_if_labs/rebuild_rendering/shared.dart';
import 'package:what_if_labs/rebuild_rendering/variants.dart';
import 'package:what_if_probe/what_if_probe.dart';

Future<Map<String, Object?>> run(WidgetTester tester, String variant) async {
  final trace = await runWorkload(
    tester,
    experiment: experimentId,
    variant: variant,
    workload: 'toggle',
    app: host(variants[variant]!()),
    autoInstrument: true,
    watch: const {'WorkItem', 'ExtractedItem', 'Header', 'RebuildHost'},
    interactions: [
      Interaction('toggle', 'Toggle the header', (t) async {
        await t.tap(find.byKey(const ValueKey('toggle')));
        await t.pump();
      }),
    ],
    observe: (_) => {'visible': visibleText()},
  );
  writeTrace(trace);
  return trace;
}

List<Map<String, Object?>> stepsOf(Map<String, Object?> trace) =>
    (trace['steps']! as List<Object?>).cast<Map<String, Object?>>();

List<Map<String, Object?>> builds(Map<String, Object?> step, [String? label]) =>
    [
      for (final e in (step['events']! as List<Object?>).cast<Map<String, Object?>>())
        if (e['type'] == 'build' && (label == null || e['label'] == label)) e,
    ];

void main() {
  for (final variant in variants.keys) {
    testWidgets('workload toggle runs against $variant', (tester) async {
      final trace = await run(tester, variant);
      expect(stepsOf(trace), hasLength(3));
    });
  }

  testWidgets(
      '[claim:eager-column-builds-every-child] a Column of non-const WorkItems '
      'rebuilds all 32 when the parent calls setState', (tester) async {
    final trace = await run(tester, 'eager-column');
    expect(builds(stepsOf(trace)[1], 'WorkItem'), hasLength(32));
  });

  testWidgets(
      '[claim:const-child-skips-parent-update] identical const WorkItems are '
      'not rebuilt when the parent calls setState', (tester) async {
    final trace = await run(tester, 'const-column');
    expect(builds(stepsOf(trace)[1], 'WorkItem'), isEmpty);
    expect(builds(stepsOf(trace)[1], 'Header'), isNotEmpty);
  });

  testWidgets(
      '[claim:extracted-widget-still-rebuilds] extracting a widget without '
      'const still rebuilds it when the parent rebuilds', (tester) async {
    final trace = await run(tester, 'extracted-widget');
    expect(builds(stepsOf(trace)[1], 'ExtractedItem'), hasLength(32));
  });

  testWidgets(
      '[claim:repaint-boundary-does-not-skip-rebuild] wrapping each child in '
      'RepaintBoundary does not stop WorkItem from rebuilding', (tester) async {
    final trace = await run(tester, 'repaint-boundary');
    expect(builds(stepsOf(trace)[1], 'WorkItem'), hasLength(32));
  });

  testWidgets(
      '[claim:listview-builder-builds-visible-only] ListView.builder builds '
      'fewer than 32 WorkItems', (tester) async {
    final trace = await run(tester, 'listview-builder');
    final mount = builds(stepsOf(trace)[0], 'WorkItem').length;
    expect(mount, inInclusiveRange(1, 31));
  });

  List<Map<String, Object?>> paints(Map<String, Object?> step, [String? label]) =>
      [
        for (final e in (step['events']! as List<Object?>).cast<Map<String, Object?>>())
          if (e['type'] == 'paint' && (label == null || e['label'] == label)) e,
      ];

  testWidgets(
      '[claim:debug-paint-counts-are-recorded] debugOnProfilePaint records '
      'WorkItem paints in debug mode', (tester) async {
    final trace = await run(tester, 'eager-column');
    expect(paints(stepsOf(trace)[1], 'WorkItem'), isNotEmpty);
    expect(
      (trace['capture']! as Map<String, Object?>)['scope'],
      contains('not profile-mode frame times'),
    );
  });

  testWidgets(
      '[claim:const-skips-build-not-paint] const WorkItems skip build on '
      'toggle but still paint in debug mode', (tester) async {
    final trace = await run(tester, 'const-column');
    expect(builds(stepsOf(trace)[1], 'WorkItem'), isEmpty);
    expect(paints(stepsOf(trace)[1], 'WorkItem'), isNotEmpty);
  });

  testWidgets(
      '[claim:repaint-boundary-skips-paint-not-build] RepaintBoundary still '
      'rebuilds WorkItem but records no WorkItem paint on toggle', (tester) async {
    final trace = await run(tester, 'repaint-boundary');
    expect(builds(stepsOf(trace)[1], 'WorkItem'), hasLength(32));
    expect(paints(stepsOf(trace)[1], 'WorkItem'), isEmpty);
  });
}
