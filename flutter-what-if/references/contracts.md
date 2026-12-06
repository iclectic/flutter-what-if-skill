# Behavioural contracts

A contract states something that must hold for a variant to count as a safe change. The Behavioural Contract Engine (`experiment-engine/contracts.mjs`) checks contracts at every step of every recorded workload, not only at the end, because two implementations can finish on the same screen after showing different things on the way.

## Kinds

| Kind | Checks | Needs |
| --- | --- | --- |
| `differential` | The variant's observation equals the baseline's at every aligned step | `observation` |
| `property` | The observation equals `expect` at every step where it is not `null` | `observation`, `expect` |
| `no-errors` | No framework or asynchronous errors were recorded | nothing |
| `lifecycle-balanced` | Every instrumented State that was initialised was disposed after the final unmount | a workload that unmounts (the default) |

Observations are keys in the object returned by `observe`. Two special keys exist: `errors` (always recorded) and `effects:<name>`, which compares only the effects with that name, such as `effects:search.request`.

Optional fields:

- `essential: true` makes a failure decisive for the outcome.
- `steps: ["add-top", "reverse"]` limits the check to interactions with those ids.
- `appliesTo: ["variant-id"]` limits it to some variants; others show *Not applicable*.
- A variant's `intendedChanges: ["contract-id"]` marks a difference as deliberate. It is reported as an intended change, not a regression.

## Statuses

| Status | Meaning |
| --- | --- |
| Passed | Held at every compared step. The detail says how many. |
| Failed | Did not hold. The detail lists each mismatching step with both values. |
| Not applicable | The contract does not apply (the baseline for differential contracts, or `appliesTo`). |
| Not tested | No step produced the observation, or the workload was not executed. |
| Inconclusive | The comparison could not be made: a missing trace, or workloads whose interaction sequences do not align. |

When an experiment has several workloads (for example a standard run and a minimised counterexample), the report's default view combines them and shows the most severe status: failed, then inconclusive, passed, not tested, not applicable. A failure found by a counterexample search is never hidden by a passing standard run.

## Semantic difference report

For each variant, the engine finds the earliest step where any differential observation or the error list diverges from the baseline and reports the step, the observation and both values. The replay jumps to it. Use it to explain *where* a refactor changes behaviour, not only *that* it does.

## Choosing contracts

Start from what the user would notice, then what other code relies on:

- visible output (`visibleText()`), focus, scroll position and selection;
- state that must survive navigation, reordering or reload;
- side effects and their order (analytics, requests, persistence);
- errors and disposal;
- accessibility semantics when the change touches widgets that carry them.

Keep each contract narrow enough that its failure explains itself. "The page count survives switching tabs" is better than "state is preserved".

## Oracles

Some properties need an oracle that knows the right answer independently of any variant. The keys lab uses a metamorphic oracle: each structural change may remove tasks, but must not change which remaining tasks are expanded. The refactoring lab uses the baseline as a differential oracle. Write oracles in the test's `observe` function and return their verdict as a boolean observation, with `null` where the oracle does not apply.
