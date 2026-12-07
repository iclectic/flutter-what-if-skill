import 'dart:convert';
import 'dart:io';

import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';

/// Static entry points called from instrumented experiment widgets.
///
/// Every call is a no-op unless a [Recorder] is active, so instrumented
/// fixtures behave like ordinary widgets outside an experiment run.
abstract final class WhatIf {
  static Recorder? _active;

  /// The recorder collecting the current workload, if any.
  static Recorder? get recorder => _active;

  /// Records one execution of a `build` method. Call it first in `build`.
  ///
  /// The cause is derived from public framework state: the first build of an
  /// element is `initial`; a build that runs while [Element.dirty] is true was
  /// scheduled (setState, an inherited dependency or a listenable); a build
  /// that runs while the element is clean was forced by a parent supplying a
  /// new configuration through [Element.update].
  static void build(BuildContext context, String label) =>
      _active?._recordBuild(context, label);

  /// Records a [State] lifecycle method such as `initState` or `dispose`.
  static void lifecycle(State state, String event) =>
      _active?._recordLifecycle(state, event);

  /// Records an application-level side effect such as a callback or request.
  static void effect(String name, [Map<String, Object?> detail = const {}]) =>
      _active?._recordEffect(name, detail);

  /// The stable experiment-local identifier of [state], or null when idle.
  static int? stateId(State state) => _active?._stateId(state);
}

/// Collects the events of one workload executed against one variant.
class Recorder {
  Recorder({
    required this.experiment,
    required this.variant,
    required this.workload,
    this.seed,
    this.clock,
  });

  final String experiment;
  final String variant;
  final String workload;
  final int? seed;

  /// Returns elapsed time on the test clock. Under `testWidgets` this is the
  /// fake clock, so values describe scheduled time rather than CPU time.
  Duration Function()? clock;

  final Expando<int> _elementIds = Expando<int>('what_if.element');
  final Expando<int> _stateIds = Expando<int>('what_if.state');
  final Expando<int> _widgetIds = Expando<int>('what_if.widget');
  final Map<int, WeakReference<Element>> _elements = <int, WeakReference<Element>>{};
  final Map<int, String> _labels = <int, String>{};
  int _nextElement = 1;
  int _nextState = 1;
  int _nextWidget = 1;
  int _sequence = 0;

  /// RuntimeType names that automatic rebuild and paint hooks record.
  ///
  /// `null` records every dirty widget when auto-instrumentation is on, which
  /// is noisy. Labs pass the widgets they care about.
  Set<String>? watch;

  /// True after [installAutoHooks] until [uninstallAutoHooks].
  bool autoInstrument = false;

  /// Remains true after uninstall so the trace can describe how it was captured.
  bool _autoUsed = false;

  RebuildDirtyWidgetCallback? _previousRebuild;
  ProfilePaintCallback? _previousPaint;

  final List<Map<String, Object?>> steps = <Map<String, Object?>>[];
  Map<String, Object?>? _step;
  List<Map<String, Object?>> _events = <Map<String, Object?>>[];

  int _stateId(State state) => _stateIds[state] ??= _nextState++;

  int _idFor(Element element, {String? label}) {
    final known = _elementIds[element];
    final id = known ?? (_elementIds[element] = _nextElement++);
    _elements[id] = WeakReference<Element>(element);
    if (label != null) _labels[id] = label;
    return id;
  }

  int? _parentId(Element element) {
    Element? parent;
    element.visitAncestorElements((ancestor) {
      parent = ancestor;
      return false;
    });
    return parent == null ? null : _idFor(parent!);
  }

  /// Instrumented elements still active in the tree, with parent links.
  List<Map<String, Object?>> treeSnapshot() {
    final nodes = <Map<String, Object?>>[];
    // Copy first: resolving parents assigns new ids and would otherwise
    // throw ConcurrentModificationError.
    for (final entry in List<MapEntry<int, WeakReference<Element>>>.from(_elements.entries)) {
      final element = entry.value.target;
      if (element == null || !element.debugIsActive) continue;
      final parent = _parentId(element);
      nodes.add(<String, Object?>{
        'element': entry.key,
        'label': _labels[entry.key] ?? element.widget.runtimeType.toString(),
        'widgetType': element.widget.runtimeType.toString(),
        if (parent != null) 'parent': parent,
        if (element is StatefulElement) 'state': _stateId(element.state),
        'instrumented': _labels.containsKey(entry.key),
      });
    }
    nodes.sort((a, b) => (a['element']! as int).compareTo(b['element']! as int));
    return nodes;
  }

  Map<String, Object?> _base(String type) => <String, Object?>{
        'seq': _sequence++,
        'type': type,
        if (clock != null) 'tUs': clock!().inMicroseconds,
      };

  void _recordBuild(BuildContext context, String label) {
    final element = context as Element;
    final known = _elementIds[element];
    final elementId = _idFor(element, label: label);
    _dropAutoBuild(elementId);
    final widget = element.widget;
    final knownWidget = _widgetIds[widget];
    final widgetId = knownWidget ?? (_widgetIds[widget] = _nextWidget++);
    final parent = _parentId(element);
    _events.add(<String, Object?>{
      ..._base('build'),
      'label': label,
      'element': elementId,
      'widget': widgetId,
      'sameConfiguration': knownWidget != null,
      'cause': known == null
          ? 'initial'
          : element.dirty
              ? 'scheduled'
              : 'parent',
      if (parent != null) 'parent': parent,
      if (element is StatefulElement) 'state': _stateId(element.state),
      'source': 'explicit',
    });
  }

  void _dropAutoBuild(int elementId) {
    _events.removeWhere((event) =>
        event['type'] == 'build' &&
        event['element'] == elementId &&
        event['source'] == 'auto');
  }

  /// Closest ancestor (including [element]) whose widget type is watched.
  String? _watchedLabel(Element element) {
    Element? current = element;
    while (current != null) {
      final name = current.widget.runtimeType.toString();
      if (watch == null || watch!.contains(name)) return name;
      Element? parent;
      current.visitAncestorElements((ancestor) {
        parent = ancestor;
        return false;
      });
      current = parent;
    }
    return null;
  }

  void _recordAutoBuild(Element element, bool builtOnce) {
    final label = element.widget.runtimeType.toString();
    if (watch != null && !watch!.contains(label)) return;
    final known = _elementIds[element];
    final elementId = _idFor(element, label: label);
    if (_events.any((event) =>
        event['type'] == 'build' && event['element'] == elementId)) {
      return;
    }
    final widget = element.widget;
    final knownWidget = _widgetIds[widget];
    final widgetId = knownWidget ?? (_widgetIds[widget] = _nextWidget++);
    final parent = _parentId(element);
    _events.add(<String, Object?>{
      ..._base('build'),
      'label': label,
      'element': elementId,
      'widget': widgetId,
      'sameConfiguration': knownWidget != null,
      'cause': !builtOnce
          ? 'initial'
          : element.dirty
              ? 'scheduled'
              : 'parent',
      if (parent != null) 'parent': parent,
      if (element is StatefulElement) 'state': _stateId(element.state),
      'source': 'auto',
    });
  }

  void _recordPaint(RenderObject renderObject) {
    final creator = renderObject.debugCreator;
    final element = creator is DebugCreator
        ? creator.element
        : creator is Element
            ? creator
            : null;
    if (element == null) return;
    final label = _watchedLabel(element);
    if (label == null) return;
    _events.add(<String, Object?>{
      ..._base('paint'),
      'label': label,
      'detail': <String, Object?>{
        'renderObject': renderObject.runtimeType.toString(),
        'widgetType': element.widget.runtimeType.toString(),
      },
      'source': 'auto',
    });
  }

  /// Subscribe to Flutter's debug rebuild and paint callbacks.
  ///
  /// These fire only in debug builds. Counts are operation counts, not
  /// profile-mode frame times.
  void installAutoHooks() {
    if (autoInstrument) return;
    autoInstrument = true;
    _autoUsed = true;
    _previousRebuild = debugOnRebuildDirtyWidget;
    _previousPaint = debugOnProfilePaint;
    debugOnRebuildDirtyWidget = (element, builtOnce) {
      _previousRebuild?.call(element, builtOnce);
      _recordAutoBuild(element, builtOnce);
    };
    debugOnProfilePaint = (renderObject) {
      _previousPaint?.call(renderObject);
      _recordPaint(renderObject);
    };
  }

  void uninstallAutoHooks() {
    if (!autoInstrument) return;
    debugOnRebuildDirtyWidget = _previousRebuild;
    debugOnProfilePaint = _previousPaint;
    autoInstrument = false;
    _previousRebuild = null;
    _previousPaint = null;
  }

  void _recordLifecycle(State state, String event) {
    _events.add(<String, Object?>{
      ..._base('lifecycle'),
      'label': state.widget.runtimeType.toString(),
      'state': _stateId(state),
      'event': event,
    });
  }

  void _recordEffect(String name, Map<String, Object?> detail) {
    _events.add(<String, Object?>{
      ..._base('effect'),
      'label': name,
      if (detail.isNotEmpty) 'detail': detail,
    });
  }

  /// Starts a semantic step. Events recorded afterwards belong to it.
  void startStep(String id, String label,
      {Map<String, Object?> args = const {}}) {
    if (_step != null) {
      throw StateError('Step "${_step!['id']}" is still open.');
    }
    _events = <Map<String, Object?>>[];
    _step = <String, Object?>{
      'index': steps.length,
      'id': id,
      'label': label,
      if (args.isNotEmpty) 'args': args,
    };
  }

  /// Closes the current step and attaches the observations made after it.
  void endStep(Map<String, Object?> observations) {
    final step = _step;
    if (step == null) throw StateError('No open step.');
    final effects = <String>[
      for (final event in _events)
        if (event['type'] == 'effect')
          event['detail'] == null
              ? event['label']! as String
              : '${event['label']} ${jsonEncode(event['detail'])}',
    ];
    steps.add(<String, Object?>{
      ...step,
      'events': _events,
      'observations': <String, Object?>{
        'effects': effects,
        ...observations,
        'tree': treeSnapshot(),
      },
    });
    _step = null;
  }

  Map<String, Object?> toJson({Map<String, Object?> extra = const {}}) =>
      <String, Object?>{
        'schema': 'what-if/trace@1',
        'experiment': experiment,
        'variant': variant,
        'workload': workload,
        if (seed != null) 'seed': seed,
        'capture': <String, Object?>{
          'mechanism': _autoUsed
              ? 'flutter_test widget test with explicit what_if_probe hooks plus debugOnRebuildDirtyWidget and debugOnProfilePaint'
              : 'flutter_test widget test with explicit what_if_probe build, lifecycle and effect hooks',
          'clock': clock == null
              ? 'none'
              : 'flutter_test fake clock, microseconds since workload start',
          'dart': Platform.version,
          'os': '${Platform.operatingSystem} ${Platform.operatingSystemVersion}',
          'mode': 'flutter test (debug, JIT, assertions enabled)',
          'scope': _autoUsed
              ? 'Explicit hooks plus automatic rebuild and paint counts for ${watch == null ? 'every dirty widget' : 'watched types: ${watch!.join(', ')}'}. Paint counts are debug-mode operation counts, not profile-mode frame times.'
              : 'Only instrumented widgets and states are recorded. Framework-internal elements are not counted.',
        },
        ...extra,
        'steps': steps,
      };

  static void activate(Recorder recorder) {
    if (WhatIf._active != null) {
      throw StateError('Another recorder is already active.');
    }
    WhatIf._active = recorder;
  }

  static void deactivate(Recorder recorder) {
    if (identical(WhatIf._active, recorder)) WhatIf._active = null;
  }
}

final RegExp _safeName = RegExp(r'^[a-z0-9][a-z0-9-]{0,80}$');

String _checked(String value) {
  if (!_safeName.hasMatch(value)) {
    throw ArgumentError.value(value, 'name', 'Use lowercase kebab case.');
  }
  return value;
}

/// The directory named by `WHAT_IF_OUT`, or null outside an engine run.
Directory? outputDirectory() {
  final path = Platform.environment['WHAT_IF_OUT'];
  if (path == null || path.isEmpty) return null;
  return Directory(path);
}

/// Writes a JSON artefact for the engine when `WHAT_IF_OUT` is set.
void writeArtifact(String experiment, String name, Object? json) {
  final root = outputDirectory();
  if (root == null) return;
  final file =
      File('${root.path}/${_checked(experiment)}/${_checked(name)}.json');
  file.parent.createSync(recursive: true);
  file.writeAsStringSync(const JsonEncoder.withIndent(' ').convert(json));
}

/// Writes a workload trace using its experiment, variant and workload names.
void writeTrace(Map<String, Object?> trace) => writeArtifact(
      trace['experiment']! as String,
      'trace--${trace['variant']}--${trace['workload']}',
      trace,
    );
