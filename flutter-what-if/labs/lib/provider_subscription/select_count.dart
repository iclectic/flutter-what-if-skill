import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:what_if_probe/what_if_probe.dart';

import 'shared.dart';

/// Alternative: the badge selects only the number of items.
class CartBadge extends StatelessWidget {
  const CartBadge({super.key});

  @override
  Widget build(BuildContext context) {
    final count = context.select<CartModel, int>((cart) => cart.items.length);
    WhatIf.build(context, 'CartBadge');
    return Row(children: [BadgeIcon(), Text('Cart: $count')]);
  }
}

Widget app() => ChangeNotifierProvider(
      create: (_) => CartModel(),
      child: const CartScreen(badge: CartBadge()),
    );
