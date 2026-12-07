# Experiment, trace and evidence formats

JSON Schemas for experiments and traces live in `assets/schemas/`. `node scripts/validate.mjs FILE…` checks experiments and evidence records, including the cross-references and integrity rules a schema cannot express (source hashes, run status, recomputed outcomes). The nine files in `labs/experiments/` are complete examples.

## Experiment (`what-if/experiment@1`)

Required: `schema`, `id`, `title`, `question`, `mode`, `hypothesis`, `baseline`, `variants`, `workloads`, `contracts`.

| Field | Notes |
| --- | --- |
| `id` | `^[a-z0-9][a-z0-9-]{0,63}$`; used in file names and trace paths |
| `mode` | `guided`, `source-analysis`, `controlled-experiment`, `runtime-investigation`, `architecture-comparison`, `regression-investigation`, `break-even` |
| `levels` | Optional `beginner`, `developer` and `internals` explanations shown at each report depth |
| `hypothesis` | See [hypothesis.md](hypothesis.md). `statement`, `intervention`, `expected`, `origin`, `independent`, `dependent`, `controlled` and `falsification` are required |
| `baseline` | The id of the variant every other one is compared with |
| `variants[]` | `id`, `label`, `summary`, `files` (relative paths, no `..`), optional `intervention`, `hypothesis`, `variables`, `attribution`, `intendedChanges`, `costs`, `limitations` |
| `workloads[]` | `id`, `label`, `interactions[]` of `{id, label}`; optional `description`, `seed`. The first workload is primary |
| `contracts[]` | `id`, `title`, `kind`, `category`, `essential`, and per kind `observation`, `expect`; optional `steps`, `appliesTo`, `description`. See [contracts.md](contracts.md) |
| `measures[]` | `id`, `label`, `unit`, `direction` (`lower`, `higher`, `none`); optional `primary` (at most one), `labels`, `steps`, `causes`, `event` (`build`, `paint`, `initState`, `didUpdateWidget`, `dispose`) |
| `graph` | `nodes[]` of `{id, label, layer, detail?}` and `edges[]` of `{from, to, label, evidence, claim?, measure?, source?, needed?, variants?}`. `hypothetical` and `unresolved` edges need `needed` |
| `tradeoffs[]` | `{id, label, basis}` with `contracts`, `measure` or `assessments` (`{variantId: {rank, note}}`) |
| `benchmark` | See [benchmarking.md](benchmarking.md) |
| `counterexample` | `{variant, contract, budget, seed, alphabet?}` describing the search the test performs |
| `test`, `package` | The test file that runs the workloads, and the package directory |
| `references[]` | `{title, url}`; only `https:` URLs are accepted |
| `limitations` | Shown in the report's evidence section |

## Trace (`what-if/trace@1`)

Written by the probe for each variant and workload to `$WHAT_IF_OUT/<experiment>/trace--<variant>--<workload>.json`.

```json
{
  "schema": "what-if/trace@1",
  "experiment": "state-ownership", "variant": "child-owned", "workload": "standard",
  "capture": { "mechanism": "flutter_test widget test with explicit what_if_probe …", "mode": "flutter test (debug, JIT, assertions enabled)", "clock": "flutter_test fake clock, microseconds since workload start", "dart": "3.14.2 …", "os": "linux …", "scope": "Only instrumented widgets and states are recorded. …" },
  "steps": [
    {
      "index": 1, "id": "add-page", "label": "Tap “+1 page”",
      "events": [{ "seq": 7, "type": "build", "tUs": 0, "label": "PagesPanel", "element": 3, "widget": 3, "sameConfiguration": true, "cause": "scheduled", "state": 2 }],
      "observations": { "visible": ["Reading session", "…"], "effects": ["analytics.pageAdded {\"total\":1}"], "tree": [{ "element": 3, "parent": 2, "label": "PagesPanel", "widgetType": "PagesPanel", "state": 2, "instrumented": true }] }
    }
  ]
}
```

Step 0 is the mount; the last step is the unmount unless `unmountAtEnd: false`. Event types are `build`, `lifecycle` (with `event` and `state`) and `effect`. Build events include `parent` (the enclosing element's id, found by walking ancestors, because `Element._parent` is private). `observations.tree` lists instrumented elements still active after the step, plus the parent that contains them. Element and State numbers are stable within a trace, not across traces.

Frame timings the user captured in Flutter DevTools are not traces. Convert a Performance snapshot with `node scripts/import-devtools.mjs --in snapshot.json --out devtools.json` and attach it as `artifacts.devtools` (`what-if/devtools@1`). The importer never invents numbers; it labels them Benchmark measured only when `connectedApp.isProfileBuild` is true.

Other artefacts written under the same directory (any `*.json` that is not a trace) are attached to the record by name: `counterexample`, `regression--<experiment>` and so on.

## Evidence record (`what-if/evidence@1`)

Written by `scripts/run.mjs`. Top-level fields: `schema`, `id` (`<experiment>--<capture time>`), `experiment`, `run`, `traces` (`{workload: {variant: trace}}`), `artifacts`, `sources` (`[{path, sha256, content}]`) and `analysis`.

`run.status` is `executed`, `failed`, `timed-out` or `not-executed`. A not-executed record has no traces, tests or measurements; the validator rejects one that does. `analysis` is derived entirely from the other fields: `node scripts/analyse.mjs FILE --write` recomputes it with the current engine and never touches the observations.

`node scripts/decision-report.mjs --evidence FILE` writes a markdown architecture decision report (`what-if/decision@1`) from that analysis. `node scripts/capture-plan.mjs` writes a runtime capture plan (`what-if/capture-plan@1`) from detected capabilities. `node scripts/attach-devtools.mjs` stores an imported snapshot as `artifacts.devtools` without changing traces or outcomes.
