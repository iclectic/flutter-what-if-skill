import 'package:flutter/material.dart';
import 'package:what_if_probe/what_if_probe.dart';

import 'shared.dart';

/// Alternative: only the response to the latest request is applied, and only
/// while the screen is mounted.
class SearchScreen extends StatefulWidget {
  const SearchScreen({required this.api, super.key});

  final FakeSearchApi api;

  @override
  State<SearchScreen> createState() => _SearchScreenState();
}

class _SearchScreenState extends State<SearchScreen> {
  String query = '';
  String? shownFor;
  List<String> results = const [];
  int latest = 0;

  Future<void> onChanged(String value) async {
    final request = ++latest;
    setState(() => query = value);
    final found = await widget.api.search(value);
    if (!mounted || request != latest) return;
    setState(() {
      shownFor = value;
      results = found;
    });
    WhatIf.effect('results.applied', {'query': value});
  }

  @override
  Widget build(BuildContext context) {
    WhatIf.build(context, 'SearchScreen');
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        TextField(key: const ValueKey('query'), onChanged: onChanged),
        ResultsView(query: query, shownFor: shownFor, results: results),
      ],
    );
  }
}

Widget screen(FakeSearchApi api) => SearchScreen(api: api);
