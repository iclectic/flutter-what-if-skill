import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:what_if_probe/what_if_probe.dart';

import 'provider_watch.dart' as watch;
import 'shared.dart';

class CartBadge extends StatelessWidget {
  const CartBadge({super.key});

  @override
  Widget build(BuildContext context) {
    final count =
        context.select<watch.CartModel, int>((model) => model.cart.items.length);
    WhatIf.build(context, 'CartBadge');
    return Row(children: [BadgeIcon(), Text('Cart: $count')]);
  }
}

class Screen extends StatelessWidget {
  const Screen({super.key});

  @override
  Widget build(BuildContext context) {
    final model = context.watch<watch.CartModel>();
    return CartChrome(
      badge: const CartBadge(),
      cart: model.cart,
      onAdd: model.add,
      onRemove: model.removeLast,
      onCoupon: model.applyCoupon,
      onGift: model.toggleGiftWrap,
    );
  }
}

Widget app() => ChangeNotifierProvider(
      create: (_) => watch.CartModel(),
      child: const Screen(),
    );
