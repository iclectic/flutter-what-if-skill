import 'package:flutter/material.dart';

import 'consumer_child.dart' as consumer_child;
import 'select_count.dart' as select_count;
import 'select_immutable_list.dart' as select_immutable_list;
import 'select_mutable_list.dart' as select_mutable_list;
import 'watch_all.dart' as watch_all;

const String experimentId = 'provider-subscription';

final Map<String, Widget Function()> variants = {
  'watch-all': watch_all.app,
  'select-count': select_count.app,
  'select-mutable-list': select_mutable_list.app,
  'select-immutable-list': select_immutable_list.app,
  'consumer-child': consumer_child.app,
};

Widget host(Widget screen) => MaterialApp(home: Scaffold(body: screen));
