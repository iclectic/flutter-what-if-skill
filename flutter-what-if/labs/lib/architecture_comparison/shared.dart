import 'package:flutter/material.dart';
import 'package:what_if_probe/what_if_probe.dart';

/// Immutable cart used by every library variant. Replacing the value, never
/// mutating [items], so a stale `select` cannot hide behind in-place updates.
class CartData {
  const CartData({
    this.items = const <String>[],
    this.coupon,
    this.giftWrap = false,
  });

  final List<String> items;
  final String? coupon;
  final bool giftWrap;

  CartData add(String item) => CartData(
        items: [...items, item],
        coupon: coupon,
        giftWrap: giftWrap,
      );

  CartData removeLast() => items.isEmpty
      ? this
      : CartData(
          items: items.sublist(0, items.length - 1),
          coupon: coupon,
          giftWrap: giftWrap,
        );

  CartData withCoupon(String code) =>
      CartData(items: items, coupon: code, giftWrap: giftWrap);

  CartData toggleWrap() =>
      CartData(items: items, coupon: coupon, giftWrap: !giftWrap);
}

class BadgeIcon extends StatelessWidget {
  // ignore: prefer_const_constructors_in_immutables
  BadgeIcon({super.key});

  @override
  Widget build(BuildContext context) {
    WhatIf.build(context, 'BadgeIcon');
    return const Icon(Icons.shopping_bag_outlined, size: 16);
  }
}

class CartChrome extends StatelessWidget {
  const CartChrome({
    required this.badge,
    required this.cart,
    required this.onAdd,
    required this.onRemove,
    required this.onCoupon,
    required this.onGift,
    super.key,
  });

  final Widget badge;
  final CartData cart;
  final VoidCallback onAdd;
  final VoidCallback onRemove;
  final VoidCallback onCoupon;
  final VoidCallback onGift;

  @override
  Widget build(BuildContext context) {
    WhatIf.build(context, 'CartChrome');
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        badge,
        Text(cart.coupon == null ? 'No coupon' : 'Coupon: ${cart.coupon}'),
        Text(cart.giftWrap ? 'Gift wrap: on' : 'Gift wrap: off'),
        for (final item in cart.items) Text('· $item'),
        Wrap(
          children: [
            TextButton(
              key: const ValueKey('add-item'),
              onPressed: onAdd,
              child: const Text('Add item'),
            ),
            TextButton(
              key: const ValueKey('remove-item'),
              onPressed: onRemove,
              child: const Text('Remove item'),
            ),
            TextButton(
              key: const ValueKey('apply-coupon'),
              onPressed: onCoupon,
              child: const Text('Apply coupon'),
            ),
            TextButton(
              key: const ValueKey('gift-wrap'),
              onPressed: onGift,
              child: const Text('Gift wrap'),
            ),
          ],
        ),
      ],
    );
  }
}

Widget host(Widget screen) => MaterialApp(home: Scaffold(body: screen));
