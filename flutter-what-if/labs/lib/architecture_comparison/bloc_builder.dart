import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:what_if_probe/what_if_probe.dart';

import 'shared.dart';

class CartCubit extends Cubit<CartData> {
  CartCubit() : super(const CartData());

  void add() => emit(state.add('Item ${state.items.length + 1}'));
  void removeLast() => emit(state.removeLast());
  void applyCoupon() => emit(state.withCoupon('SPRING'));
  void toggleGiftWrap() => emit(state.toggleWrap());
}

class CartBadge extends StatelessWidget {
  const CartBadge({super.key});

  @override
  Widget build(BuildContext context) {
    return BlocBuilder<CartCubit, CartData>(
      builder: (context, cart) {
        WhatIf.build(context, 'CartBadge');
        return Row(children: [BadgeIcon(), Text('Cart: ${cart.items.length}')]);
      },
    );
  }
}

class Screen extends StatelessWidget {
  const Screen({super.key});

  @override
  Widget build(BuildContext context) {
    final cubit = context.read<CartCubit>();
    return BlocBuilder<CartCubit, CartData>(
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
      create: (_) => CartCubit(),
      child: const Screen(),
    );
