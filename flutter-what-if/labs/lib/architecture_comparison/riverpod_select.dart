import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:what_if_probe/what_if_probe.dart';

import 'riverpod_watch.dart' as watch;
import 'shared.dart';

class CartBadge extends ConsumerWidget {
  const CartBadge({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final count = ref.watch(watch.cartProvider.select((cart) => cart.items.length));
    WhatIf.build(context, 'CartBadge');
    return Row(children: [BadgeIcon(), Text('Cart: $count')]);
  }
}

class Screen extends ConsumerWidget {
  const Screen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final cart = ref.watch(watch.cartProvider);
    final notifier = ref.read(watch.cartProvider.notifier);
    return CartChrome(
      badge: const CartBadge(),
      cart: cart,
      onAdd: notifier.add,
      onRemove: notifier.removeLast,
      onCoupon: notifier.applyCoupon,
      onGift: notifier.toggleGiftWrap,
    );
  }
}

Widget app() => const ProviderScope(child: Screen());
