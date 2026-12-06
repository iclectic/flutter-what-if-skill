import 'package:flutter/widgets.dart';

import 'shared.dart';

/// ValueKey of the task id.
Key? rowKey(Task task, int index) => ValueKey<int>(task.id);

Widget app() => const TaskList(rowKey: rowKey);
