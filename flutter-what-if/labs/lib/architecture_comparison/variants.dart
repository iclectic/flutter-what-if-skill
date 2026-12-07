import 'package:flutter/material.dart';

import 'bloc_builder.dart' as bloc_builder;
import 'bloc_selector.dart' as bloc_selector;
import 'provider_select.dart' as provider_select;
import 'provider_watch.dart' as provider_watch;
import 'riverpod_select.dart' as riverpod_select;
import 'riverpod_watch.dart' as riverpod_watch;
import 'shared.dart';

const String experimentId = 'architecture-comparison';

final Map<String, Widget Function()> variants = {
  'provider-watch': provider_watch.app,
  'provider-select': provider_select.app,
  'riverpod-watch': riverpod_watch.app,
  'riverpod-select': riverpod_select.app,
  'bloc-builder': bloc_builder.app,
  'bloc-selector': bloc_selector.app,
};

Widget wrap(Widget screen) => host(screen);
