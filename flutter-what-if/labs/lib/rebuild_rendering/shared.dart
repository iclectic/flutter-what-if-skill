import 'package:flutter/material.dart';
import 'package:what_if_probe/what_if_probe.dart';

/// A row that records every build. Used to count work, not to time paint.
class WorkItem extends StatelessWidget {
  const WorkItem({required this.index, super.key});

  final int index;

  @override
  Widget build(BuildContext context) {
    WhatIf.build(context, 'WorkItem');
    return SizedBox(height: 24, child: Text('Item $index'));
  }
}

class Header extends StatelessWidget {
  const Header({required this.compact, super.key});

  final bool compact;

  @override
  Widget build(BuildContext context) {
    WhatIf.build(context, 'Header');
    return Text(compact ? 'Compact' : 'Full header');
  }
}

/// Host that rebuilds from setState so we can see which children follow.
class RebuildHost extends StatefulWidget {
  const RebuildHost({required this.body, super.key});

  final Widget Function(bool compact) body;

  @override
  State<RebuildHost> createState() => _RebuildHostState();
}

class _RebuildHostState extends State<RebuildHost> {
  bool compact = false;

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
    WhatIf.build(context, 'RebuildHost');
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Header(compact: compact),
        TextButton(
          key: const ValueKey('toggle'),
          onPressed: () => setState(() => compact = !compact),
          child: const Text('Toggle'),
        ),
        widget.body(compact),
      ],
    );
  }
}

Widget host(Widget screen) => MaterialApp(home: Scaffold(body: screen));
