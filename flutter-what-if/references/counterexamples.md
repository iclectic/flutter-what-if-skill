# Counterexample search

A passing workload shows that two implementations agree on that workload. Before reporting that a refactor is safe, look for an input on which they disagree. Finding none within a stated budget bounds the search; it does not prove equivalence.

## Probe API

`package:what_if_probe/what_if_probe.dart` provides:

- `SeededRandom(seed)`: a deterministic generator (`nextInt`, `pick`), identical in Dart and in the engine.
- `intBetween`, `boolFlag`, `asciiFrom` and `shrinkInt`: typed draws and shrinks, identical in Dart and Node. `shrinkInt` only offers candidates whose absolute value is at most the current one (simpler means closer to zero).
- `searchCounterexample<T>({seed, budget, generate, diverges, boundary})`: tries the `boundary` cases first, then seeded random sequences from `generate`, until `diverges(sequence)` returns a failure description or the budget is spent. It then minimises the failing sequence.
- `searchProperty<T>({seed, budget, generate, property, boundary, shrink})`: the same search over a single generated value rather than a sequence. The typed-property lab uses it for cart lines.
- `minimise<T>(sequence, fails)`: delta debugging (ddmin, Zeller and Hildebrandt 2002). A reduction is kept only if it reproduces *the same failure description*, so minimisation cannot drift to a different bug. The result reports whether it is 1-minimal: removing any single remaining step makes the failure disappear.
- `guardAsync` and `describeError`: collect errors from asynchronous application code (such as `setState` after `dispose`) and strip hash codes so failure descriptions are stable across runs.

## Generators

Use the generator that matches the question:

| Generator | Use for | In the labs |
| --- | --- | --- |
| Boundary cases | Empty input, one element, duplicates, the declared workloads | Both search labs try these first |
| Seeded random sequences | Interleavings of user actions and data changes | Refactoring lab: 4 to 12 feed changes over three ids |
| Property-based checks | An invariant that must hold for every input | State ownership: the shown count equals the taps made |
| Typed value generators | Integers, flags and strings drawn from a portable seed, then shrunk | Typed-property lab: price, quantity and percent off |
| Metamorphic relations | A transformation whose effect on the output is known | Keys lab: structural changes must not change which remaining tasks are expanded |
| Async ordering | Which pending future completes first, and when the widget is disposed | Async race: type, resolve responses in any order, close the screen |

Write `diverges` as a comparison with the baseline (differential) or as an oracle. Return a short, stable description (the contract id is a good choice), not a full message that varies between runs.

## After a counterexample is found

1. Record it as the artefact `counterexample` (or `property-search` for a typed value) with the seed, budget, explored count, original and minimal sequences or values, the violated contract, expectations per variant, a description of the generator, and the result of the same search against the other variants.
2. Replay the minimal sequence against every variant as the workload `counterexample`, so contract results include it.
3. Generate a regression test from the minimal sequence with the baseline's expected values, and write it as an artefact named `regression--<experiment>`. The runner compiles and runs it against each variant in the isolated copy and records whether each outcome matched its expectation.
4. Report: the minimal sequence in user terms ("the feed lists product 1 at £15, then again at £10"), why it diverges, and the regression test.

## Reporting "not found"

Say how many sequences were explored, the generator, the seed, and the budget: "No failing schedule in 300 seeded sequences of 4 to 12 changes. This bounds the search; it is not a proof." Suggest a larger budget or a different generator when the risk justifies it.
