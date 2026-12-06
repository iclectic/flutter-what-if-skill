/// A catalogue entry. Pure Dart, so the AOT benchmark can use it without
/// Flutter.
class Product {
  const Product(this.id, this.name, this.price);

  final int id;
  final String name;
  final int price;
}

/// The operations both catalogue implementations provide.
abstract interface class Catalogue {
  List<Product> get items;

  /// The product with [id], or null.
  Product? find(int id);

  /// Replaces the first product whose id matches [product].
  void replace(Product product);

  void add(Product product);
}
