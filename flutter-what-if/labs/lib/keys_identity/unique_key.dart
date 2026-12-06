import 'package:flutter/widgets.dart';

import 'shared.dart';

/// A new UniqueKey on every build.
Key? rowKey(Task task, int index) => UniqueKey();

Widget app() => const TaskList(rowKey: rowKey);
