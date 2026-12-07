/// Read-only static analysis of a Flutter project.
///
/// Files are parsed, never resolved, compiled or executed, so the analysis
/// works on projects whose dependencies are not installed. Every finding is
/// syntactic and is reported with evidence class `statically-inferred`.
library;

import 'dart:io';

import 'package:analyzer/dart/analysis/features.dart';
import 'package:analyzer/dart/analysis/utilities.dart';
import 'package:analyzer/dart/ast/ast.dart';
import 'package:analyzer/dart/ast/visitor.dart';
import 'package:analyzer/source/line_info.dart';
import 'package:yaml/yaml.dart';

const toolVersion = '0.1.0';
const analyzerVersion = '14.7.0';

class Limits {
  const Limits({this.maxFiles = 5000, this.maxFileBytes = 1000000});
  final int maxFiles;
  final int maxFileBytes;
}

const _generatedSuffixes = [
  '.g.dart',
  '.freezed.dart',
  '.gr.dart',
  '.mocks.dart',
  '.config.dart',
];
const _skippedDirectories = {
  '.dart_tool',
  'build',
  '.git',
  '.idea',
  'ios',
  'android',
  'macos',
  'windows',
  'linux',
  'web',
};
const _frameworkPackages = [
  'provider',
  'flutter_riverpod',
  'riverpod',
  'hooks_riverpod',
  'flutter_bloc',
  'bloc',
  'get',
  'mobx',
  'flutter_mobx',
  'signals',
];

Map<String, Object?> analyseProject(
  String rootPath, {
  bool includeTests = false,
  Limits limits = const Limits(),
}) {
  final root = Directory(rootPath);
  if (!root.existsSync()) {
    throw ArgumentError('Not a directory: $rootPath');
  }
  final rootReal = root.resolveSymbolicLinksSync();
  final skipped = <Map<String, String>>[];
  final files = <File>[];
  for (final top in [if (includeTests) 'test', 'lib']) {
    final dir = Directory('$rootReal/$top');
    if (!dir.existsSync()) continue;
    _collect(dir, rootReal, files, skipped, limits);
  }
  files.sort((a, b) => a.path.compareTo(b.path));

  final units = <_Unit>[];
  final parseErrors = <Map<String, Object?>>[];
  for (final file in files) {
    final relative = _relative(file.path, rootReal);
    final length = file.lengthSync();
    if (length > limits.maxFileBytes) {
      skipped.add({'file': relative, 'reason': 'larger than ${limits.maxFileBytes} bytes'});
      continue;
    }
    String content;
    try {
      content = file.readAsStringSync();
    } on FileSystemException catch (error) {
      skipped.add({'file': relative, 'reason': 'unreadable: ${error.message}'});
      continue;
    }
    final result = parseString(
      content: content,
      path: relative,
      featureSet: FeatureSet.latestLanguageVersion(),
      throwIfDiagnostics: false,
    );
    for (final diagnostic in result.errors.take(5)) {
      final location = result.lineInfo.getLocation(diagnostic.offset);
      parseErrors.add({
        'file': relative,
        'line': location.lineNumber,
        'message': _clean(diagnostic.message),
      });
    }
    units.add(_Unit(relative, content, result.unit, result.lineInfo));
  }

  final inventory = _Inventory();
  for (final unit in units) {
    unit.unit.accept(_InventoryVisitor(inventory, unit));
  }
  final findings = <Map<String, Object?>>[];
  for (final unit in units) {
    unit.unit.accept(_FindingVisitor(inventory, unit, findings));
  }
  for (var i = 0; i < findings.length; i++) {
    findings[i] = {'id': 'F${(i + 1).toString().padLeft(3, '0')}', ...findings[i]};
  }

  return {
    'schema': 'what-if/analysis@1',
    'tool': {
      'name': 'what_if_analysis',
      'version': toolVersion,
      'analyzer': analyzerVersion,
      'method': 'Syntactic parse with package:analyzer. No resolution, compilation or execution.',
    },
    'project': _project(rootReal),
    'files': {
      'analysed': units.length,
      'skipped': skipped,
      'parseErrors': parseErrors,
    },
    'inventory': inventory.toJson(),
    'findings': findings,
    'suggestions': _suggest(findings),
  };
}

void _collect(
  Directory dir,
  String rootReal,
  List<File> files,
  List<Map<String, String>> skipped,
  Limits limits,
) {
  final entries = dir.listSync(followLinks: false)
    ..sort((a, b) => a.path.compareTo(b.path));
  for (final entity in entries) {
    final name = entity.uri.pathSegments.lastWhere((s) => s.isNotEmpty);
    if (entity is Link) {
      skipped.add({'file': _relative(entity.path, rootReal), 'reason': 'symbolic link not followed'});
    } else if (entity is Directory) {
      if (_skippedDirectories.contains(name) || name.startsWith('.')) continue;
      _collect(entity, rootReal, files, skipped, limits);
    } else if (entity is File && name.endsWith('.dart')) {
      if (_generatedSuffixes.any(name.endsWith)) {
        skipped.add({'file': _relative(entity.path, rootReal), 'reason': 'generated file'});
      } else if (files.length >= limits.maxFiles) {
        skipped.add({'file': _relative(entity.path, rootReal), 'reason': 'file limit ${limits.maxFiles} reached'});
      } else {
        files.add(entity);
      }
    }
  }
}

String _relative(String path, String root) =>
    path.startsWith('$root/') ? path.substring(root.length + 1) : path;

String _clean(String text, [int max = 160]) {
  final single = text
      .replaceAll(RegExp(r'[\u0000-\u0008\u000b-\u001f\u007f\u2028\u2029]'), '')
      .replaceAll(RegExp(r'\s+'), ' ')
      .trim();
  return single.length > max ? '${single.substring(0, max - 1)}…' : single;
}

Map<String, Object?> _project(String root) {
  final result = <String, Object?>{'name': null, 'sdk': null, 'flutter': false, 'packages': <String, Object?>{}};
  final pubspec = File('$root/pubspec.yaml');
  if (!pubspec.existsSync() || pubspec.lengthSync() > 200000) return result;
  Object? doc;
  try {
    doc = loadYaml(pubspec.readAsStringSync());
  } on Object {
    result['pubspecError'] = 'pubspec.yaml could not be parsed';
    return result;
  }
  if (doc is! YamlMap) return result;
  result['name'] = doc['name'] is String ? _clean(doc['name'] as String, 80) : null;
  final environment = doc['environment'];
  if (environment is YamlMap) {
    result['sdk'] = environment['sdk']?.toString();
    if (environment['flutter'] != null) result['flutterConstraint'] = environment['flutter'].toString();
  }
  final dependencies = doc['dependencies'];
  final locked = _lockedVersions(root);
  final packages = <String, Object?>{};
  if (dependencies is YamlMap) {
    result['flutter'] = dependencies.containsKey('flutter');
    for (final name in _frameworkPackages) {
      if (!dependencies.containsKey(name)) continue;
      final constraint = dependencies[name];
      packages[name] = {
        'constraint': constraint is String ? constraint : constraint == null ? 'any' : 'non-hosted',
        'locked': locked[name],
      };
    }
  }
  result['packages'] = packages;
  result['lockfile'] = File('$root/pubspec.lock').existsSync();
  return result;
}

Map<String, String> _lockedVersions(String root) {
  final lock = File('$root/pubspec.lock');
  if (!lock.existsSync() || lock.lengthSync() > 2000000) return {};
  try {
    final doc = loadYaml(lock.readAsStringSync());
    final packages = doc is YamlMap ? doc['packages'] : null;
    if (packages is! YamlMap) return {};
    return {
      for (final entry in packages.entries)
        if (entry.value is YamlMap && (entry.value as YamlMap)['version'] is String)
          entry.key.toString(): (entry.value as YamlMap)['version'] as String,
    };
  } on Object {
    return {};
  }
}

class _Unit {
  _Unit(this.path, this.content, this.unit, this.lineInfo);
  final String path;
  final String content;
  final CompilationUnit unit;
  final LineInfo lineInfo;
}

class _Inventory {
  final stateless = <String, String>{};
  final stateful = <String, String>{};
  final states = <String, String>{};
  final models = <String, String>{};
  final stateOwner = <String, String>{};
  final memberTypes = <String, Map<String, String>>{};

  Map<String, Object?> toJson() {
    List<Map<String, String>> list(Map<String, String> map, [String? kind]) => [
          for (final entry in (map.entries.toList()..sort((a, b) => a.key.compareTo(b.key))))
            {'name': entry.key, 'file': entry.value},
        ];
    return {
      'statelessWidgets': list(stateless),
      'statefulWidgets': list(stateful),
      'states': [
        for (final entry in (states.entries.toList()..sort((a, b) => a.key.compareTo(b.key))))
          {'name': entry.key, 'file': entry.value, 'widget': stateOwner[entry.key]},
      ],
      'models': list(models),
    };
  }
}

String _className(ClassDeclaration node) => node.namePart.typeName.lexeme;

String? _superName(ClassDeclaration node) =>
    node.extendsClause?.superclass.name.lexeme;

const _modelBases = {
  'ChangeNotifier',
  'ValueNotifier',
  'Notifier',
  'AsyncNotifier',
  'StateNotifier',
  'Cubit',
  'Bloc',
};

class _InventoryVisitor extends RecursiveAstVisitor<void> {
  _InventoryVisitor(this.inventory, this.unit);
  final _Inventory inventory;
  final _Unit unit;

  @override
  void visitClassDeclaration(ClassDeclaration node) {
    final name = _className(node);
    final base = _superName(node);
    final mixins = node.withClause?.mixinTypes.map((t) => t.name.lexeme).toSet() ?? {};
    if (base == 'StatelessWidget' || base == 'ConsumerWidget' || base == 'HookWidget') {
      inventory.stateless[name] = unit.path;
    } else if (base == 'StatefulWidget' || base == 'ConsumerStatefulWidget') {
      inventory.stateful[name] = unit.path;
    } else if (base == 'State' || base == 'ConsumerState') {
      inventory.states[name] = unit.path;
      final argument = node.extendsClause?.superclass.typeArguments?.arguments.firstOrNull;
      if (argument is NamedType) inventory.stateOwner[name] = argument.name.lexeme;
    } else if (_modelBases.contains(base) || mixins.contains('ChangeNotifier')) {
      inventory.models[name] = unit.path;
    }
    super.visitClassDeclaration(node);
  }

  @override
  void visitFieldDeclaration(FieldDeclaration node) {
    final owner = node.thisOrAncestorOfType<ClassDeclaration>();
    final type = node.fields.type;
    if (owner != null && type != null) {
      final members = inventory.memberTypes.putIfAbsent(_className(owner), () => {});
      for (final variable in node.fields.variables) {
        members[variable.name.lexeme] = type.toSource();
      }
    }
    super.visitFieldDeclaration(node);
  }

  @override
  void visitMethodDeclaration(MethodDeclaration node) {
    final owner = node.thisOrAncestorOfType<ClassDeclaration>();
    final type = node.returnType;
    if (owner != null && node.isGetter && type != null) {
      inventory.memberTypes.putIfAbsent(_className(owner), () => {})[node.name.lexeme] = type.toSource();
    }
    super.visitMethodDeclaration(node);
  }
}

class _FindingVisitor extends RecursiveAstVisitor<void> {
  _FindingVisitor(this.inventory, this.unit, this.findings);
  final _Inventory inventory;
  final _Unit unit;
  final List<Map<String, Object?>> findings;

  String? _class;
  String? _member;
  FunctionBody? _body;

  void _add(
    AstNode node,
    String kind, {
    required String severity,
    required String message,
    required String lab,
    String confidence = 'medium',
    Map<String, Object?> detail = const {},
  }) {
    final location = unit.lineInfo.getLocation(node.offset);
    findings.add({
      'kind': kind,
      'severity': severity,
      'file': unit.path,
      'line': location.lineNumber,
      'column': location.columnNumber,
      'class': _class,
      'member': _member,
      'snippet': _clean(unit.content.substring(node.offset, node.end)),
      'message': message,
      'evidence': 'statically-inferred',
      'confidence': confidence,
      'lab': lab,
      if (detail.isNotEmpty) 'detail': detail,
    });
  }

  @override
  void visitClassDeclaration(ClassDeclaration node) {
    final previous = _class;
    _class = _className(node);
    super.visitClassDeclaration(node);
    _class = previous;
  }

  @override
  void visitMethodDeclaration(MethodDeclaration node) {
    final (previousMember, previousBody) = (_member, _body);
    _member = node.name.lexeme;
    _body = node.body;
    if (_member == 'build' && inventory.states.containsKey(_class)) {
      _checkBuildSize(node);
    }
    super.visitMethodDeclaration(node);
    _member = previousMember;
    _body = previousBody;
  }

  @override
  void visitFunctionDeclaration(FunctionDeclaration node) {
    final (previousMember, previousBody) = (_member, _body);
    _member ??= node.name.lexeme;
    _body = node.functionExpression.body;
    super.visitFunctionDeclaration(node);
    _member = previousMember;
    _body = previousBody;
  }

  void _checkBuildSize(MethodDeclaration build) {
    final counter = _WidgetCounter();
    build.body.accept(counter);
    final setStates = _SetStateCounter();
    final classNode = build.thisOrAncestorOfType<ClassDeclaration>();
    classNode?.accept(setStates);
    if (setStates.count > 0 && counter.count >= 8) {
      _add(
        build,
        'broad-set-state-scope',
        severity: 'consider',
        message:
            'setState in $_class rebuilds a build method that creates about ${counter.count} widgets. If only part of it depends on the changed field, moving that state lower may narrow the rebuild.',
        lab: 'state-ownership',
        confidence: 'low',
        detail: {'widgetsCreated': counter.count, 'setStateCalls': setStates.count},
      );
    }
  }

  @override
  void visitMethodInvocation(MethodInvocation node) {
    final name = node.methodName.name;
    final target = node.target;
    final targetName = target is SimpleIdentifier ? target.name : null;
    final typeArgs = node.typeArguments?.arguments.map((t) => t.toSource()).toList() ?? const [];

    if (target == null && _isTypeName(name)) {
      // Without resolution, `Foo(...)` parses as an invocation rather than an instance creation.
      _checkKey(node, name, node.argumentList);
      if (inventory.stateful.containsKey(name)) _checkListItem(node, name, node.argumentList);
      if (name == 'BlocBuilder' || name == 'BlocSelector') {
        _add(node, name == 'BlocSelector' ? 'bloc-selector' : 'bloc-builder', severity: 'info', lab: 'architecture-comparison',
            confidence: 'medium',
            message: name == 'BlocSelector'
                ? 'BlocSelector rebuilds only when the selected value changes (compared with ==).'
                : 'BlocBuilder rebuilds this widget on every Cubit or Bloc emit.');
      }
    } else if (name == 'setState' && target == null) {
      _checkSetStateAfterAwait(node);
    } else if (targetName == 'context' && name == 'watch') {
      _add(node, 'provider-watch', severity: 'info', lab: 'provider-subscription', confidence: 'high',
          message: 'context.watch rebuilds this widget whenever ${typeArgs.firstOrNull ?? 'the model'} notifies, whichever field changed.',
          detail: {'model': typeArgs.firstOrNull});
    } else if (targetName == 'context' && name == 'select') {
      _checkSelect(node, typeArgs);
    } else if (targetName == 'Provider' && name == 'of') {
      final listen = _named(node.argumentList, 'listen');
      final listenFalse = listen is BooleanLiteral && !listen.value;
      if (!listenFalse) {
        _add(node, 'provider-watch', severity: 'info', lab: 'provider-subscription', confidence: 'high',
            message: 'Provider.of without listen: false subscribes like context.watch.',
            detail: {'model': typeArgs.firstOrNull});
      }
    } else if (targetName == 'ref' && name == 'watch') {
      final argument = node.argumentList.arguments.firstOrNull;
      final selects = argument is MethodInvocation && argument.methodName.name == 'select';
      _add(node, selects ? 'riverpod-select' : 'riverpod-watch', severity: 'info', lab: 'architecture-comparison',
          confidence: 'high',
          message: selects
              ? 'ref.watch(provider.select(...)) rebuilds only when the selected value changes (compared with ==).'
              : 'ref.watch rebuilds whenever the provider emits a new state.');
    } else if (name == 'firstWhere' || (name == 'where' && node.parent is PropertyAccess &&
        (node.parent as PropertyAccess).propertyName.name == 'first')) {
      _add(node, 'linear-lookup', severity: 'info', lab: 'break-even', confidence: 'low',
          message: 'A linear lookup. An index is only faster beyond a break-even size, and changes which duplicate wins unless built first-wins.');
    }
    super.visitMethodInvocation(node);
  }

  void _checkSelect(MethodInvocation node, List<String> typeArgs) {
    final selector = node.argumentList.arguments.firstOrNull;
    Expression? body;
    if (selector is FunctionExpression && selector.body is ExpressionFunctionBody) {
      body = (selector.body as ExpressionFunctionBody).expression;
    }
    final field = switch (body) {
      PrefixedIdentifier(:final identifier) => identifier.name,
      PropertyAccess(:final propertyName) => propertyName.name,
      _ => null,
    };
    final model = typeArgs.firstOrNull;
    const scalars = {'length': 'int', 'isEmpty': 'bool', 'isNotEmpty': 'bool'};
    final fieldType = scalars.containsKey(field) ? scalars[field] : field == null || model == null ? null : inventory.memberTypes[model]?[field];
    final collection = fieldType != null && RegExp(r'^(List|Map|Set|Iterable)\b').hasMatch(fieldType);
    final detail = {
      'model': model,
      'selector': body == null ? null : _clean(body.toSource(), 80),
      if (fieldType != null) 'selectedType': fieldType,
    };
    if (collection) {
      _add(node, 'select-collection', severity: 'consider', lab: 'provider-subscription', confidence: 'medium', detail: detail,
          message: 'select returns the $fieldType field $field. provider compares selected values with DeepCollectionEquality, so a collection mutated in place compares equal to itself and this widget is not rebuilt. Replace the collection on change, or select a derived value.');
    } else if (field != null && fieldType == null) {
      _add(node, 'select-reference', severity: 'consider', lab: 'provider-subscription', confidence: 'low', detail: detail,
          message: 'select returns the field $field, whose type could not be found in the project. If it is a collection mutated in place, the widget is not rebuilt when it changes.');
    } else {
      _add(node, 'provider-select', severity: 'info', lab: 'provider-subscription', confidence: 'high', detail: detail,
          message: 'select rebuilds only when the selected value changes.');
    }
  }

  void _checkSetStateAfterAwait(MethodInvocation node) {
    final body = _body;
    if (body == null || !body.isAsynchronous) return;
    final awaits = _AwaitFinder();
    body.accept(awaits);
    final before = awaits.offsets.where((o) => o < node.offset).toList();
    if (before.isEmpty) return;
    final lastAwait = before.reduce((a, b) => a > b ? a : b);
    final guards = _MountedFinder();
    body.accept(guards);
    final guarded = guards.offsets.any((o) => o > lastAwait && o < node.offset);
    if (guarded) return;
    _add(node, 'set-state-after-await', severity: 'risk', lab: 'async-race', confidence: 'medium',
        message: 'setState runs after an await with no mounted check in between. If the widget is disposed, or a newer request starts, while the await is pending, this may throw or apply a stale result.');
  }

  @override
  void visitInstanceCreationExpression(InstanceCreationExpression node) {
    final type = node.constructorName.type.name.lexeme;
    _checkKey(node, type, node.argumentList);
    if (inventory.stateful.containsKey(type)) _checkListItem(node, type, node.argumentList);
    super.visitInstanceCreationExpression(node);
  }

  @override
  void visitSetOrMapLiteral(SetOrMapLiteral node) {
    final element = node.elements.firstOrNull;
    if (node.elements.length == 1 && element is ForElement && element.body is MapLiteralEntry) {
      _add(node, 'map-index-literal', severity: 'consider', lab: 'refactoring-counterexample', confidence: 'medium',
          message: 'A map built with a collection-for keeps the last entry for a repeated key. If this replaces a firstWhere lookup, duplicates now resolve differently.');
    }
    super.visitSetOrMapLiteral(node);
  }

  void _checkKey(AstNode node, String type, ArgumentList arguments) {
    if (type == 'UniqueKey' && _member == 'build') {
      _add(node, 'unique-key-in-build', severity: 'risk', lab: 'keys-identity', confidence: 'high',
          message: 'UniqueKey() created in build gives the widget a new identity on every rebuild, so its State is discarded and recreated each time.');
    } else if (type == 'ObjectKey' && _member == 'build') {
      _add(node, 'object-key', severity: 'consider', lab: 'keys-identity', confidence: 'low',
          message: 'ObjectKey compares by identity. If the keyed object is recreated (for example after a reload), the State is recreated too.');
    } else if (type == 'ValueKey') {
      final argument = arguments.arguments.firstOrNull;
      if (argument is SimpleIdentifier && const {'index', 'i', 'idx'}.contains(argument.name)) {
        _add(node, 'index-key', severity: 'risk', lab: 'keys-identity', confidence: 'medium',
            message: 'A key derived from the list index identifies the position, not the item. State follows the slot when items are inserted, removed or reordered.');
      }
    }
  }

  void _checkListItem(AstNode node, String type, ArgumentList arguments) {
    if (_named(arguments, 'key') != null) return;
    AstNode? current = node.parent;
    var inCollection = false;
    for (var depth = 0; current != null && depth < 6; depth++, current = current.parent) {
      if (current is ForElement) {
        inCollection = true;
        break;
      }
      if (current is FunctionExpression) {
        final function = current;
        final invocation = current.parent?.thisOrAncestorOfType<MethodInvocation>();
        if (invocation != null) {
          final arguments = invocation.argumentList.arguments;
          final positional = arguments.any((a) => a is! NamedArgument && a.argumentExpression == function);
          if (positional && invocation.methodName.name == 'map') inCollection = true;
          final builder = arguments.whereType<NamedArgument>().any(
              (a) => a.name.lexeme == 'itemBuilder' && a.argumentExpression == function);
          if (builder) inCollection = true;
        }
        break;
      }
    }
    if (!inCollection) return;
    _add(node, 'unkeyed-stateful-item', severity: 'risk', lab: 'keys-identity', confidence: 'medium',
        message: '$type is stateful and created per list item without a key. Its State is matched by position, so it can attach to a different item when the list changes order.',
        detail: {'widget': type});
  }
}

Expression? _named(ArgumentList arguments, String name) {
  for (final argument in arguments.arguments) {
    if (argument is NamedArgument && argument.name.lexeme == name) return argument.argumentExpression;
  }
  return null;
}

bool _isTypeName(String name) =>
    name.isNotEmpty && name[0] != '_' && name[0].toUpperCase() == name[0] && name[0].toLowerCase() != name[0];

class _WidgetCounter extends RecursiveAstVisitor<void> {
  var count = 0;

  @override
  void visitInstanceCreationExpression(InstanceCreationExpression node) {
    count++;
    super.visitInstanceCreationExpression(node);
  }

  @override
  void visitMethodInvocation(MethodInvocation node) {
    if (node.target == null && _isTypeName(node.methodName.name)) count++;
    super.visitMethodInvocation(node);
  }
}

class _SetStateCounter extends RecursiveAstVisitor<void> {
  var count = 0;

  @override
  void visitMethodInvocation(MethodInvocation node) {
    if (node.methodName.name == 'setState' && node.target == null) count++;
    super.visitMethodInvocation(node);
  }
}

class _AwaitFinder extends RecursiveAstVisitor<void> {
  final offsets = <int>[];

  @override
  void visitAwaitExpression(AwaitExpression node) {
    offsets.add(node.offset);
    super.visitAwaitExpression(node);
  }

  @override
  void visitFunctionExpression(FunctionExpression node) {}
}

class _MountedFinder extends RecursiveAstVisitor<void> {
  final offsets = <int>[];

  @override
  void visitSimpleIdentifier(SimpleIdentifier node) {
    if (node.name == 'mounted') offsets.add(node.offset);
  }
}

List<Map<String, Object?>> _suggest(List<Map<String, Object?>> findings) {
  const reasons = {
    'state-ownership': 'setState rebuilds more than may depend on the change. Compare state owners and measure rebuild counts.',
    'provider-subscription': 'Widgets subscribe to models. Compare watch, select and Consumer for missed updates and avoidable rebuilds.',
    'architecture-comparison': 'The same screen is implemented with Provider, Riverpod and Bloc. Compare subscription breadth before changing library.',
    'rebuild-rendering': 'Parent rebuilds a list. Compare const, extraction, RepaintBoundary and ListView.builder; none of these is a frame time.',
    'keys-identity': 'Stateful items are matched by position or by unstable keys. Check whether State follows the item.',
    'async-race': 'Results are applied after an await without a guard. Search for orderings that leak stale results or errors.',
    'break-even': 'Linear lookups. Measure where, if anywhere, an index becomes faster at your sizes.',
    'refactoring-counterexample': 'Map indexes built last-wins. Search for inputs where the refactoring changes behaviour.',
  };
  final byLab = <String, List<Map<String, Object?>>>{};
  for (final finding in findings) {
    if (finding['severity'] == 'info' && finding['lab'] != 'provider-subscription' && finding['lab'] != 'architecture-comparison') continue;
    byLab.putIfAbsent(finding['lab']! as String, () => []).add(finding);
  }
  int weight(List<Map<String, Object?>> list) =>
      list.fold(0, (sum, f) => sum + switch (f['severity']) { 'risk' => 3, 'consider' => 2, _ => 1 });
  final entries = byLab.entries.toList()
    ..sort((a, b) {
      final order = weight(b.value).compareTo(weight(a.value));
      return order != 0 ? order : a.key.compareTo(b.key);
    });
  return [
    for (final entry in entries)
      {
        'lab': entry.key,
        'reason': reasons[entry.key],
        'findings': [for (final f in entry.value) f['id']],
      },
  ];
}
