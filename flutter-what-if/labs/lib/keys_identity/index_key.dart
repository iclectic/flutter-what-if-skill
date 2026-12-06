import 'package:flutter/widgets.dart';

import 'shared.dart';

/// ValueKey of the row index.
Key? rowKey(Task task, int index) => ValueKey<int>(index);

Widget app() => const TaskList(rowKey: rowKey);
