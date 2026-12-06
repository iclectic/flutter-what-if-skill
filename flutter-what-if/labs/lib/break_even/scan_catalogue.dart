import 'product.dart';

/// Baseline: every lookup scans the list.
class ScanCatalogue implements Catalogue {
  ScanCatalogue(Iterable<Product> products) : items = List.of(products);

  @override
  final List<Product> items;

  @override
  Product? find(int id) {
    for (final product in items) {
      if (product.id == id) return product;
    }
    return null;
  }

  @override
  void replace(Product product) {
    final index = items.indexWhere((p) => p.id == product.id);
    if (index >= 0) items[index] = product;
  }

  @override
  void add(Product product) => items.add(product);
}
