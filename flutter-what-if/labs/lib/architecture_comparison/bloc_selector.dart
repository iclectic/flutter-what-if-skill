import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:what_if_probe/what_if_probe.dart';

import 'bloc_builder.dart' as builder;
import 'shared.dart';

class CartBadge extends StatelessWidget {
  const CartBadge({super.key});

  @override
  Widget build(BuildContext context) {
    return BlocSelector<builder.CartCubit, CartData, int>(
      selector: (cart) => cart.items.length,
      builder: (context, count) {
        WhatIf.build(context, 'CartBadge');
        return Row(children: [BadgeIcon(), Text('Cart: $count')]);
      },
    );
  }
}

class Screen extends StatelessWidget {
  const Screen({super.key});

  @override
  Widget build(BuildContext context) {
    final cubit = context.read<builder.CartCubit>();
    return BlocBuilder<builder.CartCubit, CartData>(
      builder: (context, cart) => CartChrome(
        badge: const CartBadge(),
        cart: cart,
        onAdd: cubit.add,
        onRemove: cubit.removeLast,
        onCoupon: cubit.applyCoupon,
        onGift: cubit.toggleGiftWrap,
      ),
    );
  }
}

Widget app() => BlocProvider(
      create: (_) => builder.CartCubit(),
      child: const Screen(),
    );
