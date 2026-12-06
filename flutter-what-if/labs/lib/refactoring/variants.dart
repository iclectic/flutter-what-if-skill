import 'package:flutter/material.dart';

import '../break_even/indexed_catalogue.dart';
import '../break_even/product.dart';
import '../break_even/scan_catalogue.dart';
import 'first_wins_catalogue.dart';

const String experimentId = 'refactoring-counterexample';

final Map<String, Catalogue Function(Iterable<Product>)> variants = {
  'list-scan': ScanCatalogue.new,
  'map-index': IndexedCatalogue.new,
  'map-index-first-wins': FirstWinsCatalogue.new,
};

/// Prices shown for the ids a basket refers to, kept in sync with a product
/// feed that the screen applies one change at a time.
class BasketPrices extends StatefulWidget {
  const BasketPrices({required this.catalogue, this.ids = const [1, 2, 3], super.key});

  final Catalogue catalogue;
  final List<int> ids;

  @override
  State<BasketPrices> createState() => BasketPricesState();
}

class BasketPricesState extends State<BasketPrices> {
  void add(int id, int price) => setState(() => widget.catalogue.add(Product(id, 'Product $id', price)));

  void replace(int id, int price) => setState(() => widget.catalogue.replace(Product(id, 'Product $id', price)));

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        for (final id in widget.ids)
          Text(switch (widget.catalogue.find(id)) {
            null => 'Product $id: unavailable',
            final product => 'Product $id: £${product.price}',
          }),
      ],
    );
  }
}

Widget host(Catalogue catalogue, GlobalKey<BasketPricesState> key) =>
    MaterialApp(home: Scaffold(body: BasketPrices(key: key, catalogue: catalogue)));
