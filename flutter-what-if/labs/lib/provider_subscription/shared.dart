import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:what_if_probe/what_if_probe.dart';

/// The shopping cart shared by every provider subscription variant.
///
/// With [copyOnWrite] false the item list is mutated in place, which is the
/// original code. With it true every change replaces the list.
class CartModel extends ChangeNotifier {
  CartModel({this.copyOnWrite = false});

  final bool copyOnWrite;
  List<String> items = [];
  String? coupon;
  bool giftWrap = false;

  void add(String item) {
    if (copyOnWrite) {
      items = [...items, item];
    } else {
      items.add(item);
    }
    notifyListeners();
  }

  void removeLast() {
    if (items.isEmpty) return;
    if (copyOnWrite) {
      items = items.sublist(0, items.length - 1);
    } else {
      items.removeLast();
    }
    notifyListeners();
  }

  void applyCoupon(String code) {
    coupon = code;
    notifyListeners();
  }

  void toggleGiftWrap() {
    giftWrap = !giftWrap;
    notifyListeners();
  }
}

/// Stands in for a decorative widget that never reads the cart.
class BadgeIcon extends StatelessWidget {
  // ignore: prefer_const_constructors_in_immutables
  BadgeIcon({super.key});

  @override
  Widget build(BuildContext context) {
    WhatIf.build(context, 'BadgeIcon');
    return const Icon(Icons.shopping_bag_outlined, size: 16);
  }
}

class CouponLine extends StatelessWidget {
  const CouponLine({super.key});

  @override
  Widget build(BuildContext context) {
    final coupon = context.select<CartModel, String?>((cart) => cart.coupon);
    WhatIf.build(context, 'CouponLine');
    return Text(coupon == null ? 'No coupon' : 'Coupon: $coupon');
  }
}

class GiftWrapLine extends StatelessWidget {
  const GiftWrapLine({super.key});

  @override
  Widget build(BuildContext context) {
    final wrap = context.select<CartModel, bool>((cart) => cart.giftWrap);
    WhatIf.build(context, 'GiftWrapLine');
    return Text(wrap ? 'Gift wrap: on' : 'Gift wrap: off');
  }
}

class ItemList extends StatelessWidget {
  const ItemList({super.key});

  @override
  Widget build(BuildContext context) {
    final cart = context.watch<CartModel>();
    WhatIf.build(context, 'ItemList');
    return Column(children: [for (final item in cart.items) Text('· $item')]);
  }
}

class CartScreen extends StatelessWidget {
  const CartScreen({required this.badge, super.key});

  final Widget badge;

  @override
  Widget build(BuildContext context) {
    final cart = context.read<CartModel>();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        badge,
        const CouponLine(),
        const GiftWrapLine(),
        const ItemList(),
        Wrap(
          children: [
            TextButton(
              key: const ValueKey('add-item'),
              onPressed: () => cart.add('Item ${cart.items.length + 1}'),
              child: const Text('Add item'),
            ),
            TextButton(
              key: const ValueKey('remove-item'),
              onPressed: cart.removeLast,
              child: const Text('Remove item'),
            ),
            TextButton(
              key: const ValueKey('apply-coupon'),
              onPressed: () => cart.applyCoupon('SPRING'),
              child: const Text('Apply coupon'),
            ),
            TextButton(
              key: const ValueKey('gift-wrap'),
              onPressed: cart.toggleGiftWrap,
              child: const Text('Gift wrap'),
            ),
          ],
        ),
      ],
    );
  }
}
