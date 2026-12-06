import 'product.dart';

/// Alternative: lookups use a Map from id to product, rebuilt lazily after
/// every change.
class IndexedCatalogue implements Catalogue {
  IndexedCatalogue(Iterable<Product> products) : items = List.of(products);

  @override
  final List<Product> items;

  Map<int, Product>? _index;

  @override
  Product? find(int id) =>
      (_index ??= {for (final product in items) product.id: product})[id];

  @override
  void replace(Product product) {
    final index = items.indexWhere((p) => p.id == product.id);
    if (index >= 0) items[index] = product;
    _index = null;
  }

  @override
  void add(Product product) {
    items.add(product);
    _index = null;
  }
}
