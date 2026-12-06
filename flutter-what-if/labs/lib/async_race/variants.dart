import 'package:flutter/material.dart';

import 'latest_token.dart' as latest_token;
import 'mounted_guard.dart' as mounted_guard;
import 'shared.dart';
import 'unprotected.dart' as unprotected;

const String experimentId = 'async-race';

final Map<String, SearchScreenBuilder> variants = {
  'unprotected': unprotected.screen,
  'mounted-guard': mounted_guard.screen,
  'latest-token': latest_token.screen,
};

Widget host(FakeSearchApi api, SearchScreenBuilder screen) =>
    MaterialApp(home: Scaffold(body: SearchHost(api: api, screen: screen)));
