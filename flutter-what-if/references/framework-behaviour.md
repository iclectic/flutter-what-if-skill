# Framework behaviour

Behaviour the built-in labs rely on, with the versions it was verified against and how. "Test" means an executable `[claim:id]` test in `labs/test/` passed in the recorded run; re-run the lab to re-verify on another version. Documentation links are for orientation; the tests are the evidence.

Verified with Flutter 3.50.2 (stable), Dart 3.14.2, provider 6.1.5+1, flutter_riverpod 3.5.0, flutter_bloc 9.1.2 and bloc 9.2.3. Behaviour on other versions is unverified until the lab is re-run there.

## Rebuilds and ownership

| Behaviour | Claim test | Documentation |
| --- | --- | --- |
| `setState` marks the owning State's element dirty; its `build` runs on the next frame and parents pass new configurations to children, which rebuild | `owner-set-state-schedules-owner` | [State.setState](https://api.flutter.dev/flutter/widgets/State/setState.html) |
| A child-owned `setState` rebuilds only that child's subtree | `child-owned-narrows-scope` | |
| Removing a stateful child disposes its State; reinserting it creates a fresh State with initial values | `removal-disposes-state` | [State.dispose](https://api.flutter.dev/flutter/widgets/State/dispose.html) |
| A `ValueNotifier` update rebuilds only the `ValueListenableBuilder` subtree | `listenable-builder-narrows-scope` | [ValueListenableBuilder](https://api.flutter.dev/flutter/widgets/ValueListenableBuilder-class.html) |
| A parent passing the identical child widget instance does not rebuild that child | `identical-instance-skips-update` | [Element.updateChild](https://api.flutter.dev/flutter/widgets/Element/updateChild.html) |

The probe records each build's cause as `initial` (first build of an element), `scheduled` (the element was dirty, for example after `setState`) or `parent` (rebuilt because its parent supplied a new configuration).

## Keys and identity

| Behaviour | Claim test | Documentation |
| --- | --- | --- |
| Without keys, inserting above a stateful row moves its State to whichever item is now at that position | `position-matching-moves-state` | [Element.updateChildren](https://api.flutter.dev/flutter/widgets/Element/updateChildren.html) |
| `ValueKey(stableId)` keeps State with its item across insertion, reload with new instances, and reordering | `value-key-preserves-identity` | [ValueKey](https://api.flutter.dev/flutter/foundation/ValueKey-class.html) |
| `ObjectKey(item)` compares by identity, so reloaded instances get new States | `object-key-resets-on-reload` | [ObjectKey](https://api.flutter.dev/flutter/widgets/ObjectKey-class.html) |
| `UniqueKey()` created in `build` recreates every keyed State whenever the list rebuilds | `unique-key-recreates-state` | [UniqueKey](https://api.flutter.dev/flutter/foundation/UniqueKey-class.html) |
| A key derived from the index matches by position, as no key does | `index-key-equals-position` | |

## Provider 6.1.5+1

| Behaviour | Claim test | Documentation |
| --- | --- | --- |
| `context.watch<T>()` rebuilds on every `notifyListeners`, whichever field changed | `watch-rebuilds-on-any-notification` | [WatchContext.watch](https://pub.dev/documentation/provider/6.1.5+1/provider/WatchContext/watch.html) |
| `context.select<T, R>()` rebuilds only when the selected value changes | `select-filters-notifications` | [SelectContext.select](https://pub.dev/documentation/provider/6.1.5+1/provider/SelectContext/select.html) |
| Selecting a list that is then mutated in place never reports a change, so the widget shows stale data | `mutable-selection-is-stale` | |
| Replacing the list on change (copy on write) makes `select` see the change | `copy-on-write-restores-select` | |
| `Consumer` rebuilds its builder and reuses the `child` it was given | `consumer-child-is-reused` | |

Mechanism (source, provider 6.1.5+1, `lib/src/inherited_provider.dart`): `select` compares the newly selected value with the previous one using `DeepCollectionEquality`. A list selected by reference and mutated in place is the same object on both sides, so the comparison reports no change.

## Asynchrony

| Behaviour | Claim test | Documentation |
| --- | --- | --- |
| Calling `setState` after the State is disposed raises a framework error | `set-state-after-dispose-throws` | [State.mounted](https://api.flutter.dev/flutter/widgets/State/mounted.html) |
| Without a guard, a slower response for an older query overwrites newer results | `out-of-order-response-overwrites` | |

Errors from awaited application code never reach `WidgetTester.takeException`; the probe's `guardAsync` collects them so that contracts can see them.

## Dart collections

| Behaviour | Claim test | Documentation |
| --- | --- | --- |
| With unique ids, a `Map` index and a `firstWhere` scan return the same product for every id | `index-matches-scan-for-unique-ids` | |
| A map built with a collection-`for` keeps the last value for a repeated key; `firstWhere` returns the first match | `map-literal-keeps-last-duplicate` | [Maps](https://dart.dev/language/collections#maps), [Iterable.firstWhere](https://api.dart.dev/dart-core/Iterable/firstWhere.html) |
| Building the index with `putIfAbsent` keeps the first value, matching `firstWhere` | `first-wins-index-matches-scan` | [Map.putIfAbsent](https://api.dart.dev/dart-core/Map/putIfAbsent.html) |

## Riverpod 3.5.0 and Bloc 9.1.2

| Behaviour | Claim test | Documentation |
| --- | --- | --- |
| `context.watch<CartModel>()` rebuilds the badge on every notification | `provider-watch-rebuilds-on-any-notification` | [WatchContext.watch](https://pub.dev/documentation/provider/6.1.5+1/provider/WatchContext/watch.html) |
| `context.select` of `items.length` skips coupon and gift-wrap notifications | `provider-select-filters-notifications` | [SelectContext.select](https://pub.dev/documentation/provider/6.1.5+1/provider/SelectContext/select.html) |
| `ref.watch(cartProvider)` rebuilds the badge on every `CartData` replacement | `riverpod-watch-rebuilds-on-any-state` | [WidgetRef.watch](https://pub.dev/documentation/flutter_riverpod/3.5.0/flutter_riverpod/WidgetRef/watch.html) |
| `ref.watch(cartProvider.select((c) => c.items.length))` skips coupon and gift-wrap replacements | `riverpod-select-filters` | [select](https://pub.dev/documentation/flutter_riverpod/3.5.0/flutter_riverpod/ProviderListenableSelect/select.html) |
| `BlocBuilder` rebuilds the badge on every Cubit emission | `bloc-builder-rebuilds-on-any-emit` | [BlocBuilder](https://pub.dev/documentation/flutter_bloc/9.1.2/flutter_bloc/BlocBuilder-class.html) |
| `BlocSelector` of `items.length` skips coupon and gift-wrap emissions | `bloc-selector-filters` | [BlocSelector](https://pub.dev/documentation/flutter_bloc/9.1.2/flutter_bloc/BlocSelector-class.html) |

Riverpod select and BlocSelector compare with `==`. Provider select uses `DeepCollectionEquality`. The architecture lab selects an `int`, so those comparison rules agree. Switching library while still watching the whole cart left unrelated badge builds at 4, the same as Provider watch.

## Rebuild construction

| Behaviour | Claim test | Documentation |
| --- | --- | --- |
| An eager `Column` of new instances rebuilds every row when the host `setState`s | `eager-column-builds-every-child` | |
| A `const` child is skipped when the parent rebuilds | `const-child-skips-parent-update` | [Widget.canUpdate](https://api.flutter.dev/flutter/widgets/Widget/canUpdate.html) |
| Extracting a widget without `const` still rebuilds the extracted widget and its child | `extracted-widget-still-rebuilds` | |
| `RepaintBoundary` does not prevent the child's `build` from running | `repaint-boundary-does-not-skip-rebuild` | [RepaintBoundary](https://api.flutter.dev/flutter/widgets/RepaintBoundary-class.html) |
| `ListView.builder` constructs only the children in the cache extent | `listview-builder-builds-visible-only` | [ListView.builder](https://api.flutter.dev/flutter/widgets/ListView/ListView.builder.html) |
| `debugOnProfilePaint` records WorkItem paints in debug mode | `debug-paint-counts-are-recorded` | |
| const WorkItems skip build on toggle but still paint in debug mode | `const-skips-build-not-paint` | |
| `RepaintBoundary` still rebuilds WorkItem but recorded no WorkItem paint on toggle | `repaint-boundary-skips-paint-not-build` | [RepaintBoundary](https://api.flutter.dev/flutter/widgets/RepaintBoundary-class.html) |

These counts are debug-mode widget-test builds and `debugOnProfilePaint` operations. They are not layout, paint or raster cost in profile mode.

## Integer rounding

| Behaviour | Claim test | Documentation |
| --- | --- | --- |
| 3p at 50% off is 2p rounded half up and 1p truncated | `truncation-disagrees-when-remainder-at-least-50` | |
| A 0% discount on even pence matches under both rules | `even-division-matches` | |
| `debugOnRebuildDirtyWidget` records CartTotal without `WhatIf.build` | `auto-instrument-records-cart-total-without-hooks` | |

## Not covered by a recorded lab

Layout invalidation, profile-mode frame timings on a physical device, platform channels and navigation. For these, state the package or Flutter version, cite documentation, label the claim *Documented* or *Theoretical*, and add a `[claim:]` test or a DevTools profile capture in the user's workspace before relying on it.
