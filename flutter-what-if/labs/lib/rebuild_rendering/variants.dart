import 'package:flutter/material.dart';
import 'package:what_if_probe/what_if_probe.dart';

import 'shared.dart';

const String experimentId = 'rebuild-rendering';

const List<Widget> constItems = [
  WorkItem(index: 0), WorkItem(index: 1), WorkItem(index: 2), WorkItem(index: 3),
  WorkItem(index: 4), WorkItem(index: 5), WorkItem(index: 6), WorkItem(index: 7),
  WorkItem(index: 8), WorkItem(index: 9), WorkItem(index: 10), WorkItem(index: 11),
  WorkItem(index: 12), WorkItem(index: 13), WorkItem(index: 14), WorkItem(index: 15),
  WorkItem(index: 16), WorkItem(index: 17), WorkItem(index: 18), WorkItem(index: 19),
  WorkItem(index: 20), WorkItem(index: 21), WorkItem(index: 22), WorkItem(index: 23),
  WorkItem(index: 24), WorkItem(index: 25), WorkItem(index: 26), WorkItem(index: 27),
  WorkItem(index: 28), WorkItem(index: 29), WorkItem(index: 30), WorkItem(index: 31),
];

Widget _eager(bool compact) =>
    Column(children: [for (var i = 0; i < 32; i++) WorkItem(index: i)]);

Widget _constColumn(bool compact) => const Column(children: constItems);

Widget _extracted(bool compact) =>
    Column(children: [for (var i = 0; i < 32; i++) ExtractedItem(index: i)]);

class ExtractedItem extends StatelessWidget {
  // ignore: prefer_const_constructors_in_immutables
  ExtractedItem({required this.index, super.key});

  final int index;

  @override
  Widget build(BuildContext context) {
    WhatIf.build(context, 'ExtractedItem');
    return WorkItem(index: index);
  }
}

Widget _repaint(bool compact) => Column(children: [
      for (var i = 0; i < 32; i++) RepaintBoundary(child: WorkItem(index: i)),
    ]);

Widget _builder(bool compact) => SizedBox(
      height: 120,
      width: 300,
      child: ListView.builder(
        itemExtent: 24,
        itemCount: 32,
        itemBuilder: (context, index) => WorkItem(index: index),
      ),
    );

final Map<String, Widget Function()> variants = {
  'eager-column': () => RebuildHost(body: _eager),
  'const-column': () => RebuildHost(body: _constColumn),
  'extracted-widget': () => RebuildHost(body: _extracted),
  'repaint-boundary': () => RebuildHost(body: _repaint),
  'listview-builder': () => RebuildHost(body: _builder),
};
