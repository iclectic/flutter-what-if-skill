import 'package:flutter/material.dart';
import 'package:what_if_probe/what_if_probe.dart';

/// A task as loaded from storage. Refreshing creates new instances with the
/// same ids and titles.
class Task {
  Task(this.id, this.title);

  final int id;
  final String title;
}

List<Task> initialTasks() =>
    [Task(1, 'Buy milk'), Task(2, 'Write report'), Task(3, 'Call Sam')];

/// Builds the key each variant gives a row.
typedef RowKey = Key? Function(Task task, int index);

/// A row with local, user-controlled state: whether its details are expanded.
class TaskRow extends StatefulWidget {
  const TaskRow({required this.task, super.key});

  final Task task;

  @override
  State<TaskRow> createState() => _TaskRowState();
}

class _TaskRowState extends State<TaskRow> {
  bool expanded = false;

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
    WhatIf.build(context, 'TaskRow');
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        TextButton(
          onPressed: () => setState(() => expanded = !expanded),
          child: Text(widget.task.title),
        ),
        if (expanded) Text('Details: ${widget.task.title}'),
      ],
    );
  }
}

class TaskList extends StatefulWidget {
  const TaskList({required this.rowKey, super.key});

  final RowKey rowKey;

  @override
  State<TaskList> createState() => _TaskListState();
}

class _TaskListState extends State<TaskList> {
  List<Task> tasks = initialTasks();
  int nextId = 4;

  void addToTop() => setState(() => tasks = [Task(nextId++, 'Plan trip'), ...tasks]);

  void refresh() => setState(() => tasks = [for (final t in tasks) Task(t.id, t.title)]);

  void reverse() => setState(() => tasks = tasks.reversed.toList());

  void removeFirst() => setState(() => tasks = tasks.sublist(1));

  @override
  Widget build(BuildContext context) {
    WhatIf.build(context, 'TaskList');
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Wrap(
          children: [
            TextButton(key: const ValueKey('add-top'), onPressed: addToTop, child: const Text('Add to top')),
            TextButton(key: const ValueKey('refresh'), onPressed: refresh, child: const Text('Refresh')),
            TextButton(key: const ValueKey('reverse'), onPressed: reverse, child: const Text('Reverse')),
            TextButton(key: const ValueKey('remove-first'), onPressed: removeFirst, child: const Text('Remove first')),
          ],
        ),
        for (final (index, task) in tasks.indexed)
          TaskRow(key: widget.rowKey(task, index), task: task),
      ],
    );
  }
}
