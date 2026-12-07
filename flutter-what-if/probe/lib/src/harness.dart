import 'dart:async';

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
  bool autoInstrument = false,
  Set<String>? watch,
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
  recorder.watch = watch;
  Recorder.activate(recorder);
  if (autoInstrument) recorder.installAutoHooks();
  try {
    await guardAsync((asyncErrors) async {
      List<String> errors() => [...takeErrors(tester), ...asyncErrors.drain()];
      recorder.startStep('mount', 'Mount the screen');
      await tester.pumpWidget(app);
      recorder.endStep({...observe(tester), 'errors': errors()});
      for (final interaction in interactions) {
        recorder.startStep(interaction.id, interaction.label,
            args: interaction.args);
        await interaction.perform(tester);
        recorder.endStep({...observe(tester), 'errors': errors()});
      }
      if (unmountAtEnd) {
        recorder.startStep('unmount', 'Remove the screen');
        await tester.pumpWidget(const SizedBox.shrink());
        recorder.endStep(<String, Object?>{'errors': errors()});
      }
    });
  } finally {
    recorder.uninstallAutoHooks();
    Recorder.deactivate(recorder);
  }
  return recorder.toJson(extra: extra);
}

/// Errors raised by asynchronous application code, such as a `setState` after
/// `dispose` in an awaited callback. They never reach
/// [WidgetTester.takeException], so [guardAsync] collects them here.
class AsyncErrors {
  final List<String> _pending = [];

  void add(Object error) => _pending.add(describeError(error));

  List<String> drain() {
    final errors = List<String>.of(_pending);
    _pending.clear();
    return errors;
  }
}

/// Runs [body] in a zone that records uncaught asynchronous errors instead of
/// failing the test, so a variant that throws still produces evidence.
///
/// Errors thrown by [body] itself are rethrown.
Future<T> guardAsync<T>(Future<T> Function(AsyncErrors errors) body) {
  final errors = AsyncErrors();
  final result = Completer<T>();
  Zone.current
      .fork(
        specification: ZoneSpecification(
          handleUncaughtError: (self, parent, zone, error, stack) => errors.add(error),
        ),
      )
      .run(() async {
    try {
      result.complete(await body(errors));
    } catch (error, stack) {
      result.completeError(error, stack);
    }
  });
  return result.future;
}

/// First line of an error message with object hash codes removed, so the
/// same failure is described identically on every run.
String describeError(Object error) => error
    .toString()
    .split('\n')
    .first
    .trim()
    .replaceAll(RegExp(r'#[0-9a-f]{5}\b'), '');

/// Drains every exception the test binding has caught.
List<String> takeErrors(WidgetTester tester) {
  final errors = <String>[];
  for (Object? error = tester.takeException();
      error != null;
      error = tester.takeException()) {
    errors.add(describeError(error));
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