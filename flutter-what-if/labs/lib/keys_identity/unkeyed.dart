import 'package:flutter/widgets.dart';

import 'shared.dart';

/// No key: elements are matched by position and type.
Key? rowKey(Task task, int index) => null;

Widget app() => const TaskList(rowKey: rowKey);
