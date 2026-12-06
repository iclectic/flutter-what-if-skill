import 'package:flutter/material.dart';
import 'package:what_if_probe/what_if_probe.dart';

import 'shared.dart';

/// Alternative: responses are ignored once the screen has been disposed.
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

  Future<void> onChanged(String value) async {
    setState(() => query = value);
    final found = await widget.api.search(value);
    if (!mounted) return;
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
