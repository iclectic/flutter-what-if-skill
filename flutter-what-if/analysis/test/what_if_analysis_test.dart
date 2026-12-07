import 'dart:io';

import 'package:test/test.dart';
import 'package:what_if_analysis/what_if_analysis.dart';

late Directory project;

void write(String path, String content) {
  final file = File('${project.path}/$path');
  file.parent.createSync(recursive: true);
  file.writeAsStringSync(content);
}

List<Map<String, Object?>> findings(Map<String, Object?> result, [String? kind]) => [
      for (final f in (result['findings']! as List).cast<Map<String, Object?>>())
        if (kind == null || f['kind'] == kind) f,
    ];

void main() {
  setUp(() {
    project = Directory.systemTemp.createTempSync('what-if-analysis-');
    write('pubspec.yaml', '''
name: sample
environment:
  sdk: ^3.9.0
dependencies:
  flutter:
    sdk: flutter
  provider: ^6.1.0
''');
    write('pubspec.lock', '''
packages:
  provider:
    dependency: "direct main"
    source: hosted
    version: "6.1.5+1"
''');
  });

  tearDown(() => project.deleteSync(recursive: true));

  test('reads the project and pinned framework versions', () {
    write('lib/main.dart', 'void main() {}');
    final result = analyseProject(project.path);
    final info = result['project']! as Map;
    expect(info['name'], 'sample');
    expect(info['flutter'], isTrue);
    expect(info['packages'], {
      'provider': {'constraint': '^6.1.0', 'locked': '6.1.5+1'},
    });
  });

  test('finds setState after await without a mounted check', () {
    write('lib/search.dart', '''
class Search extends StatefulWidget {}
class _SearchState extends State<Search> {
  Future<void> unguarded() async {
    final r = await api();
    setState(() => results = r);
  }
  Future<void> guarded() async {
    final r = await api();
    if (!mounted) return;
    setState(() => results = r);
  }
  Future<void> before() async {
    setState(() => loading = true);
    await api();
  }
  void sync() {
    setState(() {});
  }
}
''');
    final found = findings(analyseProject(project.path), 'set-state-after-await');
    expect(found, hasLength(1));
    expect(found.single['member'], 'unguarded');
    expect(found.single['line'], 5);
    expect(found.single['lab'], 'async-race');
    expect(found.single['evidence'], 'statically-inferred');
  });

  test('classifies provider subscriptions using declared field types', () {
    write('lib/cart.dart', '''
class Cart extends ChangeNotifier {
  final List<String> items = [];
  int count = 0;
  Mystery get thing => Mystery();
}
class A extends StatelessWidget {
  Widget build(BuildContext context) {
    final a = context.watch<Cart>();
    final b = context.select<Cart, List<String>>((c) => c.items);
    final c = context.select<Cart, int>((c) => c.count);
    final d = context.select<Cart, int>((c) => c.items.length);
    final e = context.select<Cart, Mystery>((c) => c.unknown);
    final f = Provider.of<Cart>(context, listen: false);
    final g = Provider.of<Cart>(context);
    return Text('');
  }
}
''');
    final result = analyseProject(project.path);
    expect(findings(result, 'provider-watch'), hasLength(2));
    expect(findings(result, 'select-collection').single['detail'], containsPair('selectedType', 'List<String>'));
    expect(findings(result, 'provider-select'), hasLength(2));
    expect(findings(result, 'select-reference'), hasLength(1));
    final inventory = result['inventory']! as Map;
    expect(inventory['models'], [
      {'name': 'Cart', 'file': 'lib/cart.dart'},
    ]);
  });

  test('finds key hazards and unkeyed stateful list items', () {
    write('lib/list.dart', '''
class Row extends StatefulWidget { const Row({super.key}); }
class _RowState extends State<Row> {}
class Plain extends StatelessWidget {}
class L extends StatelessWidget {
  Widget build(BuildContext context) {
    return Column(children: [
      for (final t in tasks) Row(),
      for (final t in tasks) Row(key: ValueKey(t.id)),
      ...tasks.map((t) => Row()),
      ...tasks.map((t) => Plain()),
      ListView.builder(itemBuilder: (context, index) => Row(key: ValueKey(index))),
      Row(key: UniqueKey()),
    ]);
  }
}
''');
    final result = analyseProject(project.path);
    expect(findings(result, 'unkeyed-stateful-item'), hasLength(2));
    expect(findings(result, 'index-key'), hasLength(1));
    expect(findings(result, 'unique-key-in-build'), hasLength(1));
    expect(result['suggestions'], isA<List>().having((s) => (s.first as Map)['lab'], 'first lab', 'keys-identity'));
  });

  test('finds last-wins map indexes and linear lookups', () {
    write('lib/catalogue.dart', '''
class C {
  Map<int, P> index() => {for (final p in items) p.id: p};
  P find(int id) => items.firstWhere((p) => p.id == id);
  P other(int id) => items.where((p) => p.id == id).first;
  Map<int, P> fine() => {1: a, 2: b};
}
''');
    final result = analyseProject(project.path);
    expect(findings(result, 'map-index-literal'), hasLength(1));
    expect(findings(result, 'linear-lookup'), hasLength(2));
  });

  test('never follows symbolic links out of the project', () {
    final outside = Directory.systemTemp.createTempSync('what-if-outside-');
    addTearDown(() => outside.deleteSync(recursive: true));
    File('${outside.path}/secret.dart').writeAsStringSync('class Secret extends StatelessWidget {}');
    write('lib/main.dart', 'void main() {}');
    Link('${project.path}/lib/escape').createSync(outside.path);
    Link('${project.path}/lib/escape.dart').createSync('${outside.path}/secret.dart');
    final result = analyseProject(project.path);
    final files = result['files']! as Map;
    expect(files['analysed'], 1);
    expect((files['skipped']! as List).map((s) => (s as Map)['reason']), everyElement('symbolic link not followed'));
    expect((result['inventory']! as Map)['statelessWidgets'], isEmpty);
  });

  test('skips generated, oversized and build files and limits file count', () {
    write('lib/a.g.dart', 'class G extends StatelessWidget {}');
    write('lib/big.dart', '// ${'x' * 2000}');
    write('lib/ok.dart', 'class Ok extends StatelessWidget {}');
    write('build/out.dart', 'class Built extends StatelessWidget {}');
    write('.dart_tool/x.dart', 'class Tool extends StatelessWidget {}');
    final result = analyseProject(project.path, limits: const Limits(maxFileBytes: 1000));
    final files = result['files']! as Map;
    expect(files['analysed'], 1);
    expect((files['skipped']! as List).map((s) => (s as Map)['file']), containsAll(['lib/a.g.dart', 'lib/big.dart']));
    final limited = analyseProject(project.path, limits: const Limits(maxFiles: 0));
    expect((limited['files']! as Map)['analysed'], 0);
  });

  test('reports syntax errors without throwing and sanitises snippets', () {
    write('lib/broken.dart', 'class Broken extends StatelessWidget { void x( }');
    write('lib/odd.dart', '''
class S extends State<W> {
  Future<void> f() async {
    await g();
    setState(() => v = '\u2028<script>alert(1)</script>\u0007');
  }
}
''');
    final result = analyseProject(project.path);
    expect((result['files']! as Map)['parseErrors'], isNotEmpty);
    final snippet = findings(result, 'set-state-after-await').single['snippet']! as String;
    expect(snippet, isNot(contains('\u2028')));
    expect(snippet, isNot(contains('\u0007')));
    expect(snippet.length, lessThanOrEqualTo(160));
  });

  test('suggests the architecture lab for Riverpod and Bloc subscriptions', () {
    write('lib/state.dart', '''
class Badge extends StatelessWidget {
  Widget build(context) {
    final a = ref.watch(cartProvider);
    final b = ref.watch(cartProvider.select((c) => c.count));
    return Column(children: [
      BlocBuilder(builder: (_, s) => Text('\$s')),
      BlocSelector(selector: (s) => s.n, builder: (_, n) => Text('\$n')),
    ]);
  }
}
''');
    final result = analyseProject(project.path);
    expect(findings(result, 'riverpod-watch'), hasLength(1));
    expect(findings(result, 'riverpod-select'), hasLength(1));
    expect(findings(result, 'bloc-builder'), hasLength(1));
    expect(findings(result, 'bloc-selector'), hasLength(1));
    expect(
      (result['suggestions']! as List).map((s) => (s as Map)['lab']),
      contains('architecture-comparison'),
    );
  });

  test('tolerates a malformed pubspec', () {
    write('pubspec.yaml', 'name: [unclosed');
    write('lib/main.dart', 'void main() {}');
    final result = analyseProject(project.path);
    expect((result['project']! as Map)['pubspecError'], isNotNull);
  });

  test('output is deterministic', () {
    write('lib/b.dart', 'class B extends StatelessWidget {}');
    write('lib/a.dart', 'class A extends StatelessWidget {}');
    expect(analyseProject(project.path).toString(), analyseProject(project.path).toString());
  });

  test('leaves the project unchanged', () {
    write('lib/main.dart', 'class A extends StatelessWidget {}');
    String snapshot() => [
          for (final e in project.listSync(recursive: true)..sort((a, b) => a.path.compareTo(b.path)))
            '${e.path}:${e.statSync().modified.microsecondsSinceEpoch}:${e.statSync().size}',
        ].join('\n');
    final before = snapshot();
    analyseProject(project.path, includeTests: true);
    expect(snapshot(), before);
  });
}
