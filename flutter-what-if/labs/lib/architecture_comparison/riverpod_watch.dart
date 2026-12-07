import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:what_if_probe/what_if_probe.dart';

import 'shared.dart';

class Cart extends Notifier<CartData> {
  @override
  CartData build() => const CartData();

  void add() => state = state.add('Item ${state.items.length + 1}');
  void removeLast() => state = state.removeLast();
  void applyCoupon() => state = state.withCoupon('SPRING');
  void toggleGiftWrap() => state = state.toggleWrap();
}

final cartProvider = NotifierProvider<Cart, CartData>(Cart.new);

class CartBadge extends ConsumerWidget {
  const CartBadge({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final cart = ref.watch(cartProvider);
    WhatIf.build(context, 'CartBadge');
    return Row(children: [BadgeIcon(), Text('Cart: ${cart.items.length}')]);
  }
}

class Screen extends ConsumerWidget {
  const Screen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final cart = ref.watch(cartProvider);
    final notifier = ref.read(cartProvider.notifier);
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
