import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:what_if_probe/what_if_probe.dart';

import 'shared.dart';

class CartModel extends ChangeNotifier {
  CartData cart = const CartData();

  void add() {
    cart = cart.add('Item ${cart.items.length + 1}');
    notifyListeners();
  }

  void removeLast() {
    cart = cart.removeLast();
    notifyListeners();
  }

  void applyCoupon() {
    cart = cart.withCoupon('SPRING');
    notifyListeners();
  }

  void toggleGiftWrap() {
    cart = cart.toggleWrap();
    notifyListeners();
  }
}

class CartBadge extends StatelessWidget {
  const CartBadge({super.key});

  @override
  Widget build(BuildContext context) {
    final cart = context.watch<CartModel>().cart;
    WhatIf.build(context, 'CartBadge');
    return Row(children: [BadgeIcon(), Text('Cart: ${cart.items.length}')]);
  }
}

class Screen extends StatelessWidget {
  const Screen({super.key});

  @override
  Widget build(BuildContext context) {
    final model = context.watch<CartModel>();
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
      create: (_) => CartModel(),
      child: const Screen(),
    );
