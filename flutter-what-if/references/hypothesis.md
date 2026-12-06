# Hypotheses

A hypothesis is a claim the experiment can prove wrong. Write it before building variants, so that the result cannot reshape the question.

## Fields

| Field | Meaning | Example (state ownership) |
| --- | --- | --- |
| `statement` | The claim in one sentence | Moving `pagesRead` into `PagesPanel` stops `Header` and `ActivityFeed` rebuilding on every tap without changing what the user sees. |
| `intervention` | The single change | Relocate the field and its `setState` into a new `_PagesPanelState`. |
| `expected` | The observable result you expect | Builds outside the counter during taps fall from 3 per tap to 0. |
| `origin` | `user-defined` or `agent-generated` | `agent-generated` |
| `independent` | What you deliberately change | The owner of `pagesRead` |
| `dependent` | What you observe | Builds per widget and cause, visible text, State lifetimes, analytics effects |
| `controlled` | What you hold constant | Flutter and package versions, widget tree apart from the change, workload, frames pumped, surface size |
| `constraints` | Behaviour that must not change | The page count survives switching tabs |
| `confounders` | What could produce the effect for another reason | A `const` constructor added at the same time; a different number of frames pumped |
| `acceptance` | Results that support the hypothesis | Every essential contract passes and the primary measure falls |
| `falsification` | Results that refute it | Any visible difference; the count is lost after a tab switch; builds do not fall |
| `assumptions` | Things taken as given | Debug-mode build counts reflect which widgets rebuild, not how long they take |

## Writing good criteria

- Make acceptance and falsification observable in the trace or a measurement. "Feels faster" is not a criterion; "median time per batch at n = 256, k = 4 is lower with a 95 % interval excluding parity" is.
- Include at least one falsification criterion that is about behaviour, not performance. Most refactors fail on behaviour.
- Name confounders and how they are controlled. If one cannot be controlled, keep it in the list and mention it in the report.
- Do not move the goalposts. If the result falsifies the hypothesis, say so. A new hypothesis is a new experiment.

## Agent-generated hypotheses

When the user only asks "what if", generate the hypothesis from the code path you found in step 4 and show it to them before building variants if the experiment is expensive or touches their code. Label it `agent-generated`; the report shows the label.

## Common hypotheses by family

- **State ownership:** lowering state narrows rebuilds but ties the value's lifetime to the new owner (it can be disposed with it).
- **setState:** several `setState` calls in one handler produce one rebuild per frame; `setState` after `await` may run after `dispose`.
- **Provider:** `select` reduces rebuilds only when the selected value's equality changes; selecting a mutable collection hides in-place mutation.
- **Riverpod / Bloc:** `select`/`buildWhen` narrow rebuilds; equality semantics of the state class decide what counts as a change. Pin versions.
- **Keys:** a stable value key keeps State with its item; `ObjectKey` and `UniqueKey` recreate State when the object or key changes; index keys behave like no key.
- **Rendering:** `const` widgets, `RepaintBoundary` and narrower `AnimatedBuilder`s change build or paint work; measure on a device in profile mode before claiming frame time.
- **Async:** a `mounted` check prevents errors after dispose but not stale out-of-order results; a request token prevents both.
