import 'package:flutter/material.dart';

/// One priced line in a cart: unit price in pence, quantity, percent off.
class Line {
  const Line({required this.price, required this.qty, required this.discount});

  final int price;
  final int qty;
  final int discount;

  String get label => '$qty × ${price}p at $discount% off';

  Map<String, Object?> toJson() => <String, Object?>{
        'price': price,
        'qty': qty,
        'discount': discount,
        'label': label,
      };
}

/// Round half up of `price * qty * (100 - discount) / 100`.
int roundedTotal(int price, int qty, int discount) {
  final raw = price * qty * (100 - discount);
  return (raw + 50) ~/ 100;
}

/// Truncating integer division of the same product. Differs when the
/// remainder is 50 or more, for example 3p at 50% off.
int truncatingTotal(int price, int qty, int discount) {
  return price * qty * (100 - discount) ~/ 100;
}

/// Cart total with no explicit probe calls. Rebuilds are recorded by
/// automatic instrumentation.
class CartTotal extends StatefulWidget {
  const CartTotal({required this.totalOf, super.key});

  final int Function(int price, int qty, int discount) totalOf;

  @override
  State<CartTotal> createState() => CartTotalState();
}

class CartTotalState extends State<CartTotal> {
  int price = 0;
  int qty = 0;
  int discount = 0;

  void show(Line line) => setState(() {
        price = line.price;
        qty = line.qty;
        discount = line.discount;
      });

  @override
  Widget build(BuildContext context) {
    final total = widget.totalOf(price, qty, discount);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(Line(price: price, qty: qty, discount: discount).label),
        Text('Total: ${total}p'),
      ],
    );
  }
}

Widget host(Widget screen) => MaterialApp(home: Scaffold(body: screen));
