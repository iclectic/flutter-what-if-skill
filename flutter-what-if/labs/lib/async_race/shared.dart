import 'dart:async';

import 'package:flutter/material.dart';
import 'package:what_if_probe/what_if_probe.dart';

/// A search backend whose responses complete only when the test says so, in
/// any order. Nothing here touches the network.
class FakeSearchApi {
  final List<({String query, Completer<List<String>> completer})> pending = [];

  Future<List<String>> search(String query) {
    final completer = Completer<List<String>>();
    pending.add((query: query, completer: completer));
    WhatIf.effect('search.request', {'query': query});
    return completer.future;
  }

  /// Completes the [index]th oldest pending request. Returns false when there
  /// is no such request, so generated schedules can contain no-ops.
  bool resolve(int index) {
    if (index >= pending.length) return false;
    final request = pending.removeAt(index);
    request.completer.complete(['${request.query} · 1', '${request.query} · 2']);
    return true;
  }
}

/// The signature every variant's search screen implements.
typedef SearchScreenBuilder = Widget Function(FakeSearchApi api);

/// Hosts the search screen and lets the user close it while requests are in
/// flight.
class SearchHost extends StatefulWidget {
  const SearchHost({required this.api, required this.screen, super.key});

  final FakeSearchApi api;
  final SearchScreenBuilder screen;

  @override
  State<SearchHost> createState() => _SearchHostState();
}

class _SearchHostState extends State<SearchHost> {
  bool open = true;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (open) ...[
          TextButton(
            key: const ValueKey('close'),
            onPressed: () => setState(() => open = false),
            child: const Text('Close search'),
          ),
          widget.screen(widget.api),
        ] else
          const Text('Search closed'),
      ],
    );
  }
}

/// Shows the results that the screen last applied.
class ResultsView extends StatelessWidget {
  const ResultsView({required this.query, required this.shownFor, required this.results, super.key});

  final String query;
  final String? shownFor;
  final List<String> results;

  @override
  Widget build(BuildContext context) {
    WhatIf.build(context, 'ResultsView');
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('Query: $query'),
        Text(shownFor == null ? 'No results yet' : 'Results for “$shownFor”'),
        for (final result in results) Text(result),
      ],
    );
  }
}
