import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:what_if_probe/what_if_probe.dart';

class Leaf extends StatelessWidget {
  const Leaf(this.value, {super.key});
  final int value;

  @override
  Widget build(BuildContext context) {
    WhatIf.build(context, 'Leaf');
    return Text('leaf $value', textDirection: TextDirection.ltr);
  }
}

/// Used to check automatic instrumentation: no [WhatIf.build] call.
class AutoLeaf extends StatelessWidget {
  const AutoLeaf(this.value, {super.key});
  final int value;

  @override
  Widget build(BuildContext context) =>
      Text('auto $value', textDirection: TextDirection.ltr);
}

class Holder extends StatefulWidget {
  const Holder({super.key});

  @override
  State<Holder> createState() => HolderState();
}

class HolderState extends State<Holder> {
  int value = 0;

  @override
  void initState() {
    super.initState();
    WhatIf.lifecycle(this, 'initState');
  }

  @override
  void dispose() {
    WhatIf.lifecycle(this, 'dispose');
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    WhatIf.build(context, 'Holder');
    return Leaf(value);
  }
}

void main() {
  testWidgets('build causes separate scheduled builds from parent updates',
      (tester) async {
    final key = GlobalKey<HolderState>();
    final trace = await runWorkload(
      tester,
      experiment: 'probe-self-test',
      variant: 'only',
      workload: 'standard',
      app: Holder(key: key),
      interactions: <Interaction>[
        Interaction('bump', 'Call setState', (tester) async {
          key.currentState!.setState(() => key.currentState!.value++);
          await tester.pump();
        }),
        Interaction('idle', 'Pump without changes', (tester) => tester.pump()),
      ],
      observe: (tester) => <String, Object?>{'visible': visibleText()},
    );

    final steps = trace['steps']! as List<Object?>;
    List<Map<String, Object?>> events(int index) =>
        ((steps[index]! as Map<String, Object?>)['events']! as List<Object?>)
            .cast<Map<String, Object?>>();
    Map<String, Object?> observations(int index) =>
        (steps[index]! as Map<String, Object?>)['observations']!
            as Map<String, Object?>;

    expect(
      events(0).where((e) => e['type'] == 'build').map((e) => e['cause']),
      <String>['initial', 'initial'],
    );
    final bump = events(1).where((e) => e['type'] == 'build').toList();
    expect(bump.map((e) => '${e['label']}:${e['cause']}'),
        <String>['Holder:scheduled', 'Leaf:parent']);
    expect(events(0).first['event'], 'initState');
    expect(bump.first['element'],
        events(0).firstWhere((e) => e['type'] == 'build')['element']);
    final mountBuilds = events(0).where((e) => e['type'] == 'build').toList();
    expect(mountBuilds.last['parent'], mountBuilds.first['element']);
    final tree = observations(0)['tree']! as List<Object?>;
    expect(
      tree.map((n) => (n! as Map)['label']).toList(),
      containsAll(<String>['Holder', 'Leaf']),
    );
    expect(bump.first['state'], isNotNull);
    expect(bump.last['sameConfiguration'], isFalse);
    expect(observations(1)['visible'], <String>['leaf 1']);
    expect(events(2), isEmpty);
    expect(events(3).single['event'], 'dispose');
    expect(observations(3)['errors'], isEmpty);
    expect(WhatIf.recorder, isNull);
  });

  testWidgets('errors are recorded per step instead of failing the run',
      (tester) async {
    final key = GlobalKey<HolderState>();
    late HolderState detached;
    final trace = await runWorkload(
      tester,
      experiment: 'probe-self-test',
      variant: 'only',
      workload: 'errors',
      app: Holder(key: key),
      interactions: <Interaction>[
        Interaction('remove', 'Remove holder', (tester) async {
          detached = key.currentState!;
          await tester.pumpWidget(const SizedBox.shrink());
        }),
        Interaction('late-set-state', 'setState after dispose', (tester) async {
          try {
            detached.setState(() {});
          } on FlutterError catch (error) {
            FlutterError.reportError(FlutterErrorDetails(exception: error));
          }
        }),
      ],
      observe: (tester) => <String, Object?>{},
      unmountAtEnd: false,
    );
    final last = (trace['steps']! as List<Object?>).last! as Map<String, Object?>;
    final errors = (last['observations']! as Map<String, Object?>)['errors']!
        as List<Object?>;
    expect(errors.single, contains('setState() called after dispose()'));
  });

  test('SeededRandom is reproducible and matches the documented algorithm', () {
    final a = SeededRandom(42);
    final b = SeededRandom(42);
    final values = <int>[for (var i = 0; i < 5; i++) a.nextUint32()];
    expect(values, <int>[for (var i = 0; i < 5; i++) b.nextUint32()]);
    // Reference values shared with experiment-engine/random.mjs.
    expect(values.take(3), <int>[11355432, 2836018348, 476557059]);
  });

  test('minimise finds a 1-minimal failing subsequence', () async {
    final failing = <int>[5, 1, 9, 3, 7, 2, 8];
    bool hasPair(List<int> s) => s.contains(1) && s.contains(2);
    final result = await minimise<int>(failing, (s) async => hasPair(s));
    expect(result.sequence, <int>[1, 2]);
    expect(result.oneMinimal, isTrue);
    expect(result.tests, greaterThan(0));
  });

  test('minimise keeps order-dependent failures ordered', () async {
    final failing = <String>['a', 'x', 'b', 'y', 'c'];
    bool fails(List<String> s) {
      final a = s.indexOf('a');
      final c = s.indexOf('c');
      return a >= 0 && c > a;
    }

    final result = await minimise<String>(failing, (s) async => fails(s));
    expect(result.sequence, <String>['a', 'c']);
  });

  test('typed generators match the documented algorithm', () {
    final random = SeededRandom(42);
    expect(
      <int>[for (var i = 0; i < 5; i++) intBetween(random, 1, 10)],
      <int>[3, 9, 10, 7, 7],
    );
    final bits = SeededRandom(42);
    expect(
      <bool>[for (var i = 0; i < 4; i++) boolFlag(bits)],
      <bool>[false, false, true, false],
    );
    expect(shrinkInt(10, min: 0, max: 20), <int>[0, 1, 5, 2, 9]);
  });

  test('searchProperty shrinks a failing integer toward zero', () async {
    final result = await searchProperty<int>(
      seed: 3,
      budget: 80,
      generate: (random) => intBetween(random, 0, 40),
      property: (value) async => value >= 17 ? 'at-least-17' : null,
      shrink: (value) => shrinkInt(value, min: 0, max: 40),
      boundary: const <int>[0, 1],
    );
    expect(result.found, isTrue);
    expect(result.minimal!.sequence.single, 17);
    expect(result.minimal!.oneMinimal, isTrue);
  });

  testWidgets('auto-instrumentation records rebuilds and paints without WhatIf.build',
      (tester) async {
    final trace = await runWorkload(
      tester,
      experiment: 'probe-self-test',
      variant: 'auto',
      workload: 'standard',
      app: const Directionality(
        textDirection: TextDirection.ltr,
        child: AutoLeaf(0),
      ),
      autoInstrument: true,
      watch: const {'AutoLeaf'},
      interactions: <Interaction>[
        Interaction('idle', 'Pump', (t) => t.pump()),
      ],
      observe: (_) => <String, Object?>{'visible': visibleText()},
    );
    List<Map<String, Object?>> events(int index) =>
        (((trace['steps']! as List<Object?>)[index]! as Map<String, Object?>)['events']!
                as List<Object?>)
            .cast<Map<String, Object?>>();
    final mountBuilds = events(0).where((e) => e['type'] == 'build').toList();
    expect(mountBuilds, isNotEmpty);
    expect(mountBuilds.first['source'], 'auto');
    expect(mountBuilds.first['label'], 'AutoLeaf');
    expect(events(0).where((e) => e['type'] == 'paint'), isNotEmpty);
    expect(
      (trace['capture']! as Map<String, Object?>)['scope'],
      contains('debug-mode operation counts'),
    );
  });

  test('searchCounterexample tries boundaries first and records the budget',
      () async {
    final result = await searchCounterexample<int>(
      seed: 7,
      budget: 50,
      boundary: const <List<int>>[<int>[], <int>[1]],
      generate: (random) => <int>[for (var i = 0; i < 6; i++) random.nextInt(4)],
      diverges: (s) async => s.where((v) => v == 3).length >= 2 ? 'two-threes' : null,
    );
    expect(result.found, isTrue);
    expect(result.foundAt, greaterThan(2));
    expect(result.minimal!.sequence, <int>[3, 3]);

    final none = await searchCounterexample<int>(
      seed: 7,
      budget: 20,
      generate: (random) => <int>[random.nextInt(3)],
      diverges: (s) async => null,
    );
    expect(none.found, isFalse);
    expect(none.explored, 20);
  });
}
