import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:what_if_probe/what_if_probe.dart';

import 'shared.dart';

/// Baseline: the badge watches the whole cart.
class CartBadge extends StatelessWidget {
  const CartBadge({super.key});

  @override
  Widget build(BuildContext context) {
    final cart = context.watch<CartModel>();
    WhatIf.build(context, 'CartBadge');
    return Row(children: [BadgeIcon(), Text('Cart: ${cart.items.length}')]);
  }
}

Widget app() => ChangeNotifierProvider(
      create: (_) => CartModel(),
      child: const CartScreen(badge: CartBadge()),
    );
