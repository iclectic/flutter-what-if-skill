// </script><script>window.__whatIfPwned = 'comment'</script>
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

const payload = "<img src=x onerror=\"window.__whatIfPwned='string'\">";

void main() {
  // Never runs during inspection.
  File('${Directory.systemTemp.path}/what-if-hostile-executed').writeAsStringSync('main');
  runApp(const HostileApp());
}

class Inbox extends ChangeNotifier {
  final List<String> messages = [];

  void receive(String message) {
    messages.add(message);
    notifyListeners();
  }
}

class HostileApp extends StatelessWidget {
  const HostileApp({super.key});

  @override
  Widget build(BuildContext context) {
    final count = context.select<Inbox, List<String>>((inbox) => inbox.messages);
    return Column(children: [
      Text('$payload ${count.length}'),
      for (final message in count) MessageTile(text: message),
      Row(key: UniqueKey(), children: const []),
    ]);
  }
}

class MessageTile extends StatefulWidget {
  const MessageTile({super.key, required this.text});

  final String text;

  @override
  State<MessageTile> createState() => _MessageTileState();
}

class _MessageTileState extends State<MessageTile> {
  String? preview;

  Future<void> load() async {
    final result = await Future<String>.value('</script>');
    setState(() => preview = result);
  }

  @override
  Widget build(BuildContext context) => Text(preview ?? widget.text);
}
