import 'package:flutter/widgets.dart';

import 'shared.dart';

/// ObjectKey of the task instance.
Key? rowKey(Task task, int index) => ObjectKey(task);

Widget app() => const TaskList(rowKey: rowKey);
