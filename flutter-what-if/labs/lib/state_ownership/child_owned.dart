import 'package:flutter/material.dart';
import 'package:what_if_probe/what_if_probe.dart';

import 'shared.dart';

/// Alternative: `pagesRead` moves into the panel that displays it.
class SessionScreen extends StatefulWidget {
  const SessionScreen({super.key});

  @override
  State<SessionScreen> createState() => _SessionScreenState();
}

class _SessionScreenState extends State<SessionScreen> {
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
    super.dispose();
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
        if (tab == 0) const PagesPanel() else const NotesPanel(),
        ActivityFeed(entries: activity),
      ],
    );
  }
}

class PagesPanel extends StatefulWidget {
  const PagesPanel({super.key});

  @override
  State<PagesPanel> createState() => _PagesPanelState();
}

class _PagesPanelState extends State<PagesPanel> {
  int pagesRead = 0;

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

  void addPage() {
    setState(() => pagesRead++);
    logPageAdded(pagesRead);
  }

  @override
  Widget build(BuildContext context) {
    WhatIf.build(context, 'PagesPanel');
    return Row(
      children: [
        Text('Pages read: $pagesRead'),
        FilledButton(
          key: const ValueKey('add-page'),
          onPressed: addPage,
          child: const Text('+1 page'),
        ),
      ],
    );
  }
}
