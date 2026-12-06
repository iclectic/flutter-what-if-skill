import 'package:flutter/material.dart';

import 'child_owned.dart' as child_owned;
import 'parent_notifier.dart' as parent_notifier;
import 'parent_set_state.dart' as parent_set_state;
import 'stable_sibling.dart' as stable_sibling;

const String experimentId = 'state-ownership';

/// Variant identifiers mapped to the screen each one builds.
final Map<String, Widget Function()> variants = {
  'parent-set-state': () => const parent_set_state.SessionScreen(),
  'child-owned': () => const child_owned.SessionScreen(),
  'parent-notifier': () => const parent_notifier.SessionScreen(),
  'stable-sibling': () => const stable_sibling.SessionScreen(),
};

Widget host(Widget screen) => MaterialApp(home: Scaffold(body: screen));
