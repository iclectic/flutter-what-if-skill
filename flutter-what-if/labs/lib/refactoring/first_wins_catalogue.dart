import '../break_even/product.dart';

/// Alternative: a lazily rebuilt Map index that keeps the first product for
/// each id, as a scan does.
class FirstWinsCatalogue implements Catalogue {
  FirstWinsCatalogue(Iterable<Product> products) : items = List.of(products);

  @override
  final List<Product> items;

  Map<int, Product>? _index;

  @override
  Product? find(int id) => (_index ??= _build())[id];

  Map<int, Product> _build() {
    final index = <int, Product>{};
    for (final product in items) {
      index.putIfAbsent(product.id, () => product);
    }
    return index;
  }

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
