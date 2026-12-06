import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:what_if_probe/what_if_probe.dart';

import 'shared.dart';

/// Alternative: the badge selects the item list, which the model mutates in
/// place.
class CartBadge extends StatelessWidget {
  const CartBadge({super.key});

  @override
  Widget build(BuildContext context) {
    final items = context.select<CartModel, List<String>>((cart) => cart.items);
    WhatIf.build(context, 'CartBadge');
    return Row(children: [BadgeIcon(), Text('Cart: ${items.length}')]);
  }
}

Widget app() => ChangeNotifierProvider(
      create: (_) => CartModel(),
      child: const CartScreen(badge: CartBadge()),
    );
