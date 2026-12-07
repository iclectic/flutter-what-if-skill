# Evidence, outcomes and trade-offs

## Evidence classes

Every claim in an explanation or report has one of these classes. Use the weakest class that is true.

| Class | Meaning | Example |
| --- | --- | --- |
| Theoretical | Follows from reasoning about the design; not checked | "Moving state lower should narrow the rebuild." |
| Documented | Stated in framework or package documentation (cite the URL and version) | `State.mounted` is false after `dispose`. |
| Simulated | Produced by a model or replay of predefined events, not by running the code | A teaching animation of the element tree |
| Statically inferred | Read from source without running it | The analyser's `set-state-after-await` finding |
| Experimentally observed | Recorded from running the code under a defined workload | Builds per widget in a `flutter test` trace |
| Benchmark measured | Timed with a stated method, environment and uncertainty | Median time per batch with a bootstrap interval |
| Inconclusive | Evidence exists but does not decide the question | Two variants within measurement noise |

Never promote a class. A simulated or inferred result does not become observed by being likely; a debug-mode build count does not become a timing.

## Intervention graph

The graph shows the causal chain the explanation relies on: nodes are states of the system, edges are claimed causal steps. Each edge carries an evidence type that the engine resolves against the run:

| Edge evidence | Resolved as |
| --- | --- |
| `observed` | Supported when the experiment executed; unverified otherwise |
| `test` (with `claim`) | Supported when the `[claim:id]` test passed in this run; contradicted when it failed; unverified when it did not run |
| `documented` (with `source`) | Documented, with the link |
| `inferred` | Statically inferred |
| `hypothetical`, `unresolved` | Shown dashed, with `needed`: the evidence that would settle it (required) |

An edge can be restricted to the variants it applies to. The report lets the reader filter by variant and inspect each edge's basis.

## Variant outcomes

The engine classifies each variant from the combined contract results and the primary measure (`experiment-engine/outcome.mjs`):

| Outcome | When |
| --- | --- |
| Reference implementation | The baseline |
| Insufficient environment capabilities | The variant was not executed |
| Behavioural regression detected | An essential contract fails that the baseline passes (and the change is not intended). A better measure never offsets this. |
| Behavioural equivalence not established | An essential contract is inconclusive or not tested |
| Partial improvement | Fixes some baseline failures but shares others, without breaking anything the baseline passes |
| Verified improvement within the tested scope | All essential contracts hold (or it fixes baseline failures), the primary measure improves or is not needed, and there are no recorded costs |
| Improvement with additional trade-offs | As above, but with recorded costs, a worse secondary measure, or a fix that costs more of the primary measure |
| No meaningful improvement observed | Contracts hold but the primary measure does not improve, or the difference is within measurement variability |
| Regression in the measured scope | Contracts hold but the primary measure is worse |
| Inconclusive evidence | Contracts hold but no measure of benefit was declared |

The experiment's conclusion is one of: at least one alternative viable, original preferable under tested conditions, inconclusive, or insufficient environment. "Original preferable" is a first-class result.

## Trade-offs

Trade-off dimensions have a basis:

- **contracts**: ranked by how many of the listed contracts each variant passes;
- **measure**: the recorded value of a measure;
- **assessment**: a ranked judgement with a note, such as readability or how visible the intent is. Assessments are always labelled as such and never mixed into measured values.

The Pareto front marks variants that no other variant beats on every selected dimension. The weighted reading order in the report is a reading aid that the user controls; it is not a score and is never reported as one.

## Provenance in the record

An evidence record (`what-if/evidence@1`) contains the experiment definition, the run (capture time, host, Flutter and Dart versions, locked package versions, isolation strategy, whether the original changed, every command executed with its exit code), the traces, artefacts (counterexamples, regression tests, benchmarks, optional imported DevTools frames), every source file with its SHA-256, and the analysis. `node scripts/validate.mjs` checks the hashes, rejects records that claim results without execution, and recomputes the analysis to detect edited outcomes.

`node scripts/decision-report.mjs` turns a record into an architecture decision report. Status is Accepted, Rejected, Deferred or Proposed according to the engine's conclusion. The document copies measured numbers from the record and states when frame times were not measured.
