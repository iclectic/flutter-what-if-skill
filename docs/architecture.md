# Architecture

The skill has four parts that communicate through JSON files: a Dart probe that records what happens, a Node engine that decides what it means, a set of scripts that orchestrate runs safely, and a report that presents the result. Each part can be tested on its own, and the recorded evidence can be re-analysed without re-running anything.

```mermaid
flowchart LR
  subgraph Project["User project (read-only)"]
    src[Source, pubspec, lockfile]
  end
  subgraph Skill["flutter-what-if/"]
    analyser[analysis/<br/>static analyser]
    scripts[scripts/<br/>detect, inspect, isolate,<br/>scaffold, run, validate, patch]
    probe[probe/<br/>what_if_probe]
    engine[experiment-engine/<br/>contracts, outcomes, stats]
    report[assets/report/<br/>single-file HTML]
  end
  ws[(Workspace copy)]
  ev[(Evidence record)]
  src -- parse only --> analyser
  src -- copy, no symlinks --> ws
  scripts -- flutter test, AOT benchmark --> ws
  probe -. instruments tests in .-> ws
  ws -- traces, artefacts --> scripts
  scripts --> ev
  engine -- analysis block --> ev
  ev --> report
  scripts -- patch file, outside project --> patch[(proposed.patch)]
```

## Probe (`probe/`, Dart)

A test-only package. `WhatIf.build`, `WhatIf.lifecycle` and `WhatIf.effect` are called from widget code to record builds (with their cause: initial, scheduled or parent), State lifecycle events and side effects. `runWorkload` drives `Interaction`s with a `WidgetTester`, captures visible text, errors and effects after each step, and writes a `what-if/trace@1` file when `WHAT_IF_OUT` is set. `guardAsync` collects errors from awaited application code that would otherwise bypass the test framework. Passing `autoInstrument: true` and a `watch` set records rebuilds and debug-mode paints of named widget types without those explicit calls, using `debugOnRebuildDirtyWidget` and `debugOnProfilePaint`. Paint events are debug-mode operations, not profile-mode frame times.

`searchCounterexample` generates interaction sequences from a seeded xorshift generator (boundary cases first), stops at the first divergence and minimises it with delta debugging. `searchProperty`, `intBetween`, `boolFlag`, `asciiFrom` and `shrinkInt` generate and shrink typed values. The same generator is implemented in the engine so a recorded seed can be reproduced and checked from either side.

## Engine (`experiment-engine/`, Node, built-in modules only)

- `contracts.mjs` evaluates four kinds of contract (differential, property, no-errors, lifecycle-balanced) against aligned traces and returns one of five statuses with the first step where a contract was violated.
- `analyse.mjs` combines contract results across workloads, computes measures and secondary changes, and produces semantic difference reports.
- `outcome.mjs` classifies each variant (for example *behavioural regression*, *verified improvement*, *improvement with trade-offs*, *performance regression*) and the experiment as a whole (alternatives viable, original preferable, inconclusive, insufficient environment). The rules are fixed and tested; they do not depend on the language model.
- `stats.mjs` and `benchmark.mjs` summarise samples with medians and percentile-bootstrap intervals, compare only results whose operating checksums match, and locate break-even points only between measured sizes.
- `pareto.mjs` computes the non-dominated set across declared measures, contracts and recorded assessments, keeping subjective assessments separate.
- `diff.mjs` produces line diffs and unified patches that `git apply` accepts.
- `schema.mjs` is a small JSON Schema validator, so nothing needs installing.
- `node/` holds the parts that touch the system: isolation into temporary directories with fingerprints of the original, environment detection, evidence assembly with source hashes, process execution without a shell and with timeouts, and benchmark compilation with `dart compile exe`.

## Scripts (`scripts/`)

Command-line entry points used by the agent. Each script refuses to write into the inspected project, parses arguments only when run directly, and exports its core function for tests. `run.mjs` copies the package, runs `flutter test --reporter json` offline (unless network access is approved), collects traces and artefacts, executes generated regression tests against each variant in the copy, runs benchmarks when declared, and writes an evidence record with the engine's analysis. `import-devtools.mjs` converts a DevTools Performance snapshot into a labelled artefact. `import-timeline.mjs` converts a Chrome-format Flutter timeline the same way, copying only named Frame events. `profile-run.mjs` attempts `flutter run --profile --trace-startup` on a listed desktop or device and writes that artefact, or a not-executed / failed record with no invented timings. `attach-devtools.mjs` stores a snapshot artefact on a record without changing traces or outcomes. `decision-report.mjs` writes a markdown architecture decision from the engine's conclusion. `capture-plan.mjs` states what this machine can capture and does not collect observations.

## Static analyser (`analysis/`, Dart)

Parses (without resolving) a project's Dart files with package:analyzer and reports widgets, States, models and pattern findings with locations. It is used to locate code and suggest a lab; its findings are always labelled *Statically inferred*.

## Report (`assets/report/`)

`scripts/report.mjs` validates records, then inlines the modules, styles and font into one HTML file: modules are loaded through an import map of base64 `data:` URLs, records are embedded as escaped JSON, and a Content Security Policy forbids network access. The view code builds the DOM with text nodes only. Sections appear only when there is evidence for them (no replay without traces, no measurements without a run, no property-search view without a generated-input artefact). Replay shows the recorded element tree (instrumented widgets plus the parent that contains them) and labels debug-mode paint events separately from builds. Presentation mode (`P`, or the expand control) hides the rail and secondary sections. The break-even and evidence sections can rewrite the recorded `run.mjs` command for different sizes, lookups and samples; that string is a command, not a new measurement, and the chart stays the captured run. `scripts/import-devtools.mjs` converts a DevTools Performance snapshot into a labelled artefact shown in the evidence section; frame times are Benchmark measured only when the snapshot is a profile build.

## Evidence lifecycle

1. The experiment JSON is validated (schema and cross-references).
2. `run.mjs` produces a record with `run`, `traces`, `artifacts` and `sources`, then calls the engine for `analysis`.
3. `validate.mjs --strict` re-hashes sources, checks run status against content, and recomputes `analysis` to confirm it matches.
4. `report.mjs` renders one or more records; `gallery.mjs` renders a static index for GitHub Pages.

Because `analysis` is derived, engine improvements can be applied to old records with `scripts/analyse.mjs --write` without touching observations.

## Decisions

Architecture decisions are recorded in [`adr/`](adr/). ADR 0007 records that the report replays evidence and does not execute Flutter in the browser.
