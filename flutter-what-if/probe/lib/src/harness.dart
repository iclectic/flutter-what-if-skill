import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'recorder.dart';

/// One semantic user interaction. Equivalent interactions share an [id]
/// across variants, which is how the engine aligns their traces.
class Interaction {
  const Interaction(this.id, this.label, this.perform,
      {this.args = const <String, Object?>{}});

  final String id;
  final String label;
  final Future<void> Function(WidgetTester tester) perform;
  final Map<String, Object?> args;

  Map<String, Object?> toJson() =>
      <String, Object?>{'id': id, 'label': label, if (args.isNotEmpty) 'args': args};
}

/// Collects observations after an interaction has settled.
typedef Observe = Map<String, Object?> Function(WidgetTester tester);

/// Runs [interactions] against [app] and returns the recorded trace.
///
/// Uncaught framework errors are captured per step with
/// [WidgetTester.takeException] so that a failing variant still produces a
/// complete trace instead of aborting the comparison.
Future<Map<String, Object?>> runWorkload(
  WidgetTester tester, {
  required String experiment,
  required String variant,
  required String workload,
  required Widget app,
  required List<Interaction> interactions,
  required Observe observe,
  int? seed,
  bool unmountAtEnd = true,
  Map<String, Object?> extra = const <String, Object?>{},
}) async {
  final start = tester.binding.clock.now();
  final recorder = Recorder(
    experiment: experiment,
    variant: variant,
    workload: workload,
    seed: seed,
    clock: () => tester.binding.clock.now().difference(start),
  );
  Recorder.activate(recorder);
  try {
    recorder.startStep('mount', 'Mount the screen');
    await tester.pumpWidget(app);
    recorder.endStep(_observe(tester, observe));
    for (final interaction in interactions) {
      recorder.startStep(interaction.id, interaction.label,
          args: interaction.args);
      await interaction.perform(tester);
      recorder.endStep(_observe(tester, observe));
    }
    if (unmountAtEnd) {
      recorder.startStep('unmount', 'Remove the screen');
      await tester.pumpWidget(const SizedBox.shrink());
      recorder.endStep(<String, Object?>{'errors': _errors(tester)});
    }
  } finally {
    Recorder.deactivate(recorder);
  }
  return recorder.toJson(extra: extra);
}

Map<String, Object?> _observe(WidgetTester tester, Observe observe) {
  final errors = _errors(tester);
  return <String, Object?>{...observe(tester), 'errors': errors};
}

List<String> _errors(WidgetTester tester) {
  final errors = <String>[];
  for (Object? error = tester.takeException();
      error != null;
      error = tester.takeException()) {
    errors.add(error.toString().split('\n').first.trim());
  }
  return errors;
}

/// The data of every onstage [Text] in tree order, optionally below [within].
List<String> visibleText({Finder? within}) {
  final texts = within == null
      ? find.byType(Text)
      : find.descendant(of: within, matching: find.byType(Text));
  return <String>[
    for (final element in texts.evaluate())
      () {
        final text = element.widget as Text;
        return text.data ?? text.textSpan?.toPlainText() ?? '';
      }(),
  ];
}