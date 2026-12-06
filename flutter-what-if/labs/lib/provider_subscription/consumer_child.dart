import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:what_if_probe/what_if_probe.dart';

import 'shared.dart';

/// Alternative: a Consumer rebuilds only the count text and reuses the icon
/// through its child parameter.
class CartBadge extends StatelessWidget {
  const CartBadge({super.key});

  @override
  Widget build(BuildContext context) {
    WhatIf.build(context, 'CartBadge');
    return Consumer<CartModel>(
      builder: (context, cart, icon) {
        WhatIf.build(context, 'BadgeText');
        return Row(children: [icon!, Text('Cart: ${cart.items.length}')]);
      },
      child: BadgeIcon(),
    );
  }
}

Widget app() => ChangeNotifierProvider(
      create: (_) => CartModel(),
      child: const CartScreen(badge: CartBadge()),
    );
