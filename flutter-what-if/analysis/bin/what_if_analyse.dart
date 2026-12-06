import 'dart:convert';
import 'dart:io';

import 'package:what_if_analysis/what_if_analysis.dart';

const usage = '''
Usage: dart run what_if_analysis:what_if_analyse PROJECT [--out FILE] [--include-tests]

Parses the Dart files of a Flutter project and reports patterns worth an
experiment. Read-only: nothing in PROJECT is written, compiled or executed.''';

void main(List<String> args) {
  String? project;
  String? out;
  var includeTests = false;
  for (var i = 0; i < args.length; i++) {
    switch (args[i]) {
      case '--out' when i + 1 < args.length:
        out = args[++i];
      case '--include-tests':
        includeTests = true;
      case '-h' || '--help':
        stdout.writeln(usage);
        return;
      case final value when !value.startsWith('-') && project == null:
        project = value;
      default:
        stderr.writeln('Unknown argument: ${args[i]}\n\n$usage');
        exitCode = 2;
        return;
    }
  }
  if (project == null || !Directory(project).existsSync()) {
    stderr.writeln('PROJECT must be an existing directory.\n\n$usage');
    exitCode = 2;
    return;
  }
  final result = analyseProject(project, includeTests: includeTests);
  final json = const JsonEncoder.withIndent('  ').convert(result);
  if (out == null) {
    stdout.writeln(json);
  } else {
    File(out).writeAsStringSync('$json\n');
    final findings = result['findings']! as List;
    stderr.writeln('${findings.length} findings written to $out');
  }
}
