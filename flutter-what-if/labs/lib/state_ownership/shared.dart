import 'package:flutter/material.dart';
import 'package:what_if_probe/what_if_probe.dart';

/// Widgets shared unchanged by every state ownership variant.

class Header extends StatelessWidget {
  const Header({required this.compact, required this.onToggle, super.key});

  final bool compact;
  final VoidCallback onToggle;

  @override
  Widget build(BuildContext context) {
    WhatIf.build(context, 'Header');
    return Row(
      children: [
        Text(compact ? 'Session' : 'Reading session'),
        TextButton(
          key: const ValueKey('toggle-compact'),
          onPressed: onToggle,
          child: Text(compact ? 'Expand' : 'Compact'),
        ),
      ],
    );
  }
}

class Tabs extends StatelessWidget {
  const Tabs({required this.tab, required this.onSelect, super.key});

  final int tab;
  final ValueChanged<int> onSelect;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        TextButton(
          key: const ValueKey('tab-progress'),
          onPressed: () => onSelect(0),
          child: Text(tab == 0 ? '• Progress' : 'Progress'),
        ),
        TextButton(
          key: const ValueKey('tab-notes'),
          onPressed: () => onSelect(1),
          child: Text(tab == 1 ? '• Notes' : 'Notes'),
        ),
      ],
    );
  }
}

class NotesPanel extends StatelessWidget {
  const NotesPanel({super.key});

  @override
  Widget build(BuildContext context) => const Text('No notes yet');
}

/// Stands in for an expensive sibling subtree that never reads the counter.
class ActivityFeed extends StatelessWidget {
  const ActivityFeed({required this.entries, super.key});

  final List<String> entries;

  @override
  Widget build(BuildContext context) {
    WhatIf.build(context, 'ActivityFeed');
    return Column(children: [for (final entry in entries) Text(entry)]);
  }
}

const List<String> activity = ['Started chapter 3', 'Bookmarked page 41'];

/// Records the analytics side effect that every variant must preserve.
void logPageAdded(int total) =>
    WhatIf.effect('analytics.pageAdded', {'total': total});
