# Counterfactual variants

A counterfactual is the code as it would be if one decision had gone the other way. The comparison is only interpretable if the variants differ in that decision and nothing else.

## The one-variable rule

- Copy the baseline into each variant file and change only the intervention. Put everything else in a shared file that every variant imports (the labs use `shared.dart`).
- Set `variables` on each variant: `0` for the baseline, `1` for a single change. If a variant changes two things (a new owner *and* a new notification mechanism), either split it into two variants or set `variables: 2` and write an `attribution` note. The validator warns when a multi-variable variant has no note.
- Keep the same widget tree shape where the question is not about the tree. A variant that adds a `const` constructor while moving state changes two variables.
- Record known costs in `costs`. They become trade-offs in the outcome and report, so they are never forgotten when a variant wins on its primary measure.

## Which variants to build

1. **The baseline**: the user's code as it is.
2. **The proposal**: the change the user asked about.
3. **The strongest alternative**: the variant an experienced reviewer would suggest instead. If the proposal wins against a weak alternative only, the experiment proves little.
4. **A diagnostic variant** when it sharpens the explanation: one expected to fail for a known reason (for example `select` on a list mutated in place, or `UniqueKey()` in `build`). If it unexpectedly passes, the explanation is wrong.

## Families

**State ownership and setState.** Move the field and its `setState` to the lowest widget that needs it; compare with a parent-owned `ValueNotifier` plus `ValueListenableBuilder`, and with hoisting the unchanged subtree into a stable instance. Contracts: visible output, state surviving navigation or tab switches, side effects. Measures: builds outside the changed subtree during the interaction (`labels`, `steps`), split by cause (`initial`, `scheduled`, `parent`).

**Provider.** Compare `context.watch<T>()`, `context.select<T, R>()`, `Consumer<T>` with a `child`, and `Selector`. Always include the equality of the selected value as a variable: a selected mutable collection is a different experiment from a selected scalar. Pin `provider` exactly (the labs use 6.1.5+1).

**Riverpod and Bloc.** Compare `ref.watch(provider)` with `ref.watch(provider.select(...))`, or `BlocBuilder` with `BlocSelector`. State classes' `==` decides what counts as a change, so make equality a controlled variable. Pin the exact package versions in the experiment's pubspec and record them; behaviour differs across major versions. The `architecture-comparison` lab pins flutter_riverpod 3.5.0, flutter_bloc 9.1.2 and bloc 9.2.3 and shows that switching library while keeping a broad subscription does not reduce badge rebuilds; narrowing the subscription does, in all three libraries. Riverpod and BlocSelector compare with `==`; Provider select uses `DeepCollectionEquality`. A user's project still needs its own `[claim:]` tests if it selects a type whose equality differs.

**Keys and identity.** Compare no key, `ValueKey(stableId)`, `ObjectKey(item)`, `UniqueKey()` and index-derived keys under the operations the list really sees: insert at the top, reload with new instances, reorder, remove. State held in rows (expansion, text fields, animations) is what reveals identity bugs.

**Rebuild and rendering.** `const` constructors, extracting widgets, `RepaintBoundary`, eager `Column` versus `ListView.builder`. The `rebuild-rendering` lab records that const rows skip `updateChild` (32 builds on toggle fall to 0) but still paint in the debug-mode count, extraction without const adds a layer of rebuilds (32 becomes 64), `RepaintBoundary` does not skip `build()` and recorded no WorkItem paint on toggle, and `ListView.builder` builds a window (16 of 32 on the test surface). Those paint counts are `debugOnProfilePaint` operations, not profile-mode frame times. Measure frame times only in profile mode on a device or desktop target and label them with the device.

**Typed totals and rounding.** Compare the user's shortcut with an oracle on generated inputs, not only the even cases they typed. The `typed-property-search` lab shows that truncating integer division matches a 0% discount on 199p and disagrees at 1p with 1% off.

**Async.** Compare no guard, a `mounted` check, a latest-request token, cancellation, and debouncing. Drive completion order explicitly with completers so every ordering can be explored (the async-race lab's `FakeSearchApi.resolve(index)`).

**Data structures and algorithms.** A list scan versus an index, eager versus lazy work. These are usually break-even questions; see [benchmarking.md](benchmarking.md). Also check semantics: indexes change which duplicate wins.

## Naming

Use ids that say what changed (`child-owned`, `select-count`, `value-key`, `latest-token`), and labels a reader recognises (`ValueKey(task.id)`). Ids must match `^[a-z0-9][a-z0-9-]*$`.
