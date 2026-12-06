import 'package:flutter/material.dart';

import 'indexed_catalogue.dart';
import 'product.dart';
import 'scan_catalogue.dart';

const String experimentId = 'break-even';

final Map<String, Catalogue Function(Iterable<Product>)> variants = {
  'list-scan': ScanCatalogue.new,
  'map-index': IndexedCatalogue.new,
};

/// Shows the price of the product a user looks up.
class PriceLookup extends StatefulWidget {
  const PriceLookup({required this.catalogue, super.key});

  final Catalogue catalogue;

  @override
  State<PriceLookup> createState() => PriceLookupState();
}

class PriceLookupState extends State<PriceLookup> {
  int? id;

  void lookUp(int value) => setState(() => id = value);

  void reprice(int value, int price) => setState(() {
        final current = widget.catalogue.find(value);
        if (current != null) widget.catalogue.replace(Product(value, current.name, price));
      });

  void add(Product product) => setState(() => widget.catalogue.add(product));

  @override
  Widget build(BuildContext context) {
    final product = id == null ? null : widget.catalogue.find(id!);
    return Column(
      children: [
        Text(id == null ? 'Nothing looked up' : product == null ? 'No product $id' : '${product.name}: £${product.price}'),
        Text('${widget.catalogue.items.length} products'),
      ],
    );
  }
}

Widget host(Catalogue catalogue, GlobalKey<PriceLookupState> key) =>
    MaterialApp(home: Scaffold(body: PriceLookup(key: key, catalogue: catalogue)));
