import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:what_if_probe/what_if_probe.dart';

import 'shared.dart';

/// Alternative: the screen still owns `pagesRead`, but exposes it through a
/// ValueNotifier so that only a ValueListenableBuilder rebuilds on change.
class SessionScreen extends StatefulWidget {
  const SessionScreen({super.key});

  @override
  State<SessionScreen> createState() => _SessionScreenState();
}

class _SessionScreenState extends State<SessionScreen> {
  final ValueNotifier<int> pagesRead = ValueNotifier<int>(0);
  bool compact = false;
  int tab = 0;

  @override
  void initState() {
    super.initState();
    WhatIf.lifecycle(this, 'initState');
  }

  @override
  void dispose() {
    WhatIf.lifecycle(this, 'dispose');
    pagesRead.dispose();
    super.dispose();
  }

  void addPage() {
    pagesRead.value++;
    logPageAdded(pagesRead.value);
  }

  @override
  Widget build(BuildContext context) {
    WhatIf.build(context, 'SessionScreen');
    return Column(
      children: [
        Header(
          compact: compact,
          onToggle: () => setState(() => compact = !compact),
        ),
        Tabs(tab: tab, onSelect: (value) => setState(() => tab = value)),
        if (tab == 0)
          PagesPanel(pagesRead: pagesRead, onAdd: addPage)
        else
          const NotesPanel(),
        ActivityFeed(entries: activity),
      ],
    );
  }
}

class PagesPanel extends StatelessWidget {
  const PagesPanel({required this.pagesRead, required this.onAdd, super.key});

  final ValueListenable<int> pagesRead;
  final VoidCallback onAdd;

  @override
  Widget build(BuildContext context) {
    WhatIf.build(context, 'PagesPanel');
    return Row(
      children: [
        ValueListenableBuilder<int>(
          valueListenable: pagesRead,
          builder: (context, value, _) {
            WhatIf.build(context, 'PagesText');
            return Text('Pages read: $value');
          },
        ),
        FilledButton(
          key: const ValueKey('add-page'),
          onPressed: onAdd,
          child: const Text('+1 page'),
        ),
      ],
    );
  }
}
