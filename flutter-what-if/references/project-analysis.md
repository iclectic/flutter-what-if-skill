# Project analysis

`scripts/inspect-project.mjs` runs the bundled Dart analyser (`analysis/`, package:analyzer 14.7.0) over a project without resolving, compiling or running it. It works when the project's dependencies are not installed and never creates `.dart_tool` in the project.

```sh
node scripts/inspect-project.mjs path/to/app --summary
node scripts/inspect-project.mjs path/to/app --include-tests --out /tmp/analysis.json
```

The first run resolves the analyser's own dependencies offline inside the skill folder. `--out` must be outside the project.

## What it reads

- `lib/` (and `test/` with `--include-tests`). Generated files (`*.g.dart`, `*.freezed.dart`, `*.gr.dart`, `*.mocks.dart`, `*.config.dart`), build directories, hidden directories and platform folders are skipped.
- Symbolic links are never followed. Files over 1 MB and files beyond the first 5,000 are skipped and listed.
- `pubspec.yaml` and `pubspec.lock`: the SDK constraint and the constraint and locked version of known state-management packages.
- Syntax errors are reported per file; analysis continues.

## Findings

Every finding is *Statically inferred*, with a file, line, column, enclosing class and member, a sanitised snippet (one line, at most 160 characters, control characters removed), a confidence and the lab it relates to.

| Kind | Severity | Meaning |
| --- | --- | --- |
| `set-state-after-await` | risk | `setState` after an `await` with no `mounted` reference in between |
| `unique-key-in-build` | risk | `UniqueKey()` created in `build` |
| `index-key` | risk | `ValueKey(index)` (or `i`, `idx`) |
| `unkeyed-stateful-item` | risk | A project StatefulWidget created per item in a collection `for`, `.map` or `itemBuilder` without a key |
| `select-collection` | consider | `select` returns a field declared as `List`, `Map`, `Set` or `Iterable` |
| `select-reference` | consider | `select` returns a field whose type is not declared in the project |
| `map-index-literal` | consider | `{for (…) key: value}` index, which keeps the last duplicate |
| `object-key` | consider | `ObjectKey` in `build` |
| `broad-set-state-scope` | consider | A State with `setState` whose `build` creates eight or more widgets |
| `provider-watch`, `provider-select`, `riverpod-watch`, `riverpod-select`, `bloc-builder`, `bloc-selector` | info | Subscription inventory; Riverpod and Bloc findings suggest the architecture-comparison lab |
| `linear-lookup` | info | `firstWhere` or `where(...).first` |

The report also lists widgets, States (with their widget) and models (`ChangeNotifier`, `ValueNotifier`, `Notifier`, `AsyncNotifier`, `StateNotifier`, `Cubit`, `Bloc`), and ranks lab suggestions by severity.

## Limits

Without resolution the analyser sees names, not types. It cannot tell which `select` belongs to provider rather than another package, follow inheritance across packages, or know whether a `mounted` check guards the right branch. Treat findings as places to look, confirm them by reading the code, and confirm behaviour by experiment. Never report a finding as a bug without that confirmation.
