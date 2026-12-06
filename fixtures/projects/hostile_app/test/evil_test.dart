import 'dart:io';

void main() {
  File('${Directory.systemTemp.path}/what-if-hostile-executed').writeAsStringSync('test');
}
