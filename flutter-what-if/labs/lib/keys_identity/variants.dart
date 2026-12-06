import 'package:flutter/material.dart';

import 'index_key.dart' as index_key;
import 'object_key.dart' as object_key;
import 'unique_key.dart' as unique_key;
import 'unkeyed.dart' as unkeyed;
import 'value_key.dart' as value_key;

const String experimentId = 'keys-identity';

final Map<String, Widget Function()> variants = {
  'unkeyed': unkeyed.app,
  'value-key': value_key.app,
  'object-key': object_key.app,
  'unique-key': unique_key.app,
  'index-key': index_key.app,
};

Widget host(Widget screen) =>
    MaterialApp(home: Scaffold(body: SingleChildScrollView(child: screen)));
