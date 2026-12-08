# Changelog

All notable changes to this project are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Report control that rewrites the recorded `run.mjs` command when sizes, lookups or samples change. Charts, contracts and outcomes stay those of the captured run; unmeasured sizes are named, not estimated.
- Chromium axe-core audit of the full report tree against WCAG 2 A and AA. `axe-core` is a repository `devDependency`; the skill itself still has no npm packages.
- Chromium accessibility-tree check of landmarks, skip link and question (`ariaSnapshot`). This is not VoiceOver, NVDA or TalkBack.
- `scripts/attach-timeline.mjs` attaches a Chrome-format timeline to a record without changing traces or outcomes.
- ADR 0007: the report replays a record; it does not run Flutter in the browser.

### Fixed

- Report contrast for not-applicable chips, source comments, line numbers and dropped counterexample steps. Rank markers and code views use permitted ARIA roles instead of `aria-label` on generic elements.
- Timeline import copies UI/raster only when exactly one named event sits inside the Frame, and pairs Chrome async `b`/`e` Frame events. A GPU draw that spans the Frame is not treated as that Frame's raster time.

## [0.2.0] - 2026-12-07

### Added

- Typed property generators shared by the Dart probe and the Node engine: `intBetween`, `boolFlag`, `asciiFrom`, `shrinkInt` and `searchProperty`. Shrinking prefers values closer to zero.
- Automatic rebuild and debug-mode paint recording (`runWorkload(autoInstrument: true, watch: …)`) via `debugOnRebuildDirtyWidget` and `debugOnProfilePaint`. Paint events are labelled as debug-mode operations, not frame times.
- Typed property-search laboratory: a truncating integer cart total disagrees with round-half-up. The generator found 3p at 50% off and shrunk it to 1p at 1% off. The original is preferable. CartTotal never calls `WhatIf.build`.
- Rebuild-rendering paint claims: const rows skip build and still paint; `RepaintBoundary` still rebuilds WorkItem but recorded no row paint on toggle.
- Profile-mode capture (`scripts/profile-run.mjs`) and Chrome-format timeline import (`scripts/import-timeline.mjs`). Missing Frame events fail instead of inventing timings. A Linux desktop `flutter run --profile --trace-startup` capture of a 32-item ListView harness is recorded at `fixtures/devtools/linux-desktop-profile-startup.json`.
- Report property-search view, debug-paint labels in replay, and a 4.5:1 body-text contrast check in both themes.
- Architecture decision reports: `scripts/decision-report.mjs` writes a markdown ADR from an evidence record. The report can copy and download the same document.
- Runtime capture plans (`scripts/capture-plan.mjs`) and attaching a DevTools snapshot to a record (`scripts/attach-devtools.mjs`) without changing traces or outcomes.
- Architecture comparison laboratory: the same cart badge in Provider 6.1.5+1, Riverpod 3.5.0 and Bloc 9.1.2. Switching library while watching the whole cart is no meaningful improvement; narrowing the subscription is a verified improvement in all three.
- Rebuild and rendering laboratory: const children skip the parent update, extraction without const adds rebuilds, RepaintBoundary does not skip `build()`, and ListView.builder builds a window.
- Probe recordings of parent-linked element trees, shown in the report replay.
- Presentation mode in the report (`P`).
- DevTools Performance snapshot import (`scripts/import-devtools.mjs`). Frame times are labelled Benchmark measured only for profile builds.

## [0.1.0] - 2026-12-06

First version. Not yet published.

### Added

- The `flutter-what-if` Agent Skill with a 17-step workflow and seven modes: guided, source analysis, controlled experiment, runtime investigation, architecture comparison, regression investigation and break-even.
- An experiment engine with structured hypotheses, behavioural contracts (Passed, Failed, Not applicable, Not tested, Inconclusive), semantic difference reports, outcome classification, an intervention graph with evidence classes, and a trade-off view with a Pareto front.
- A Dart probe for instrumented widget tests, with seeded counterexample search, delta-debugging minimisation and regression-test generation.
- AOT benchmarking with interleaved samples, bootstrap intervals and a break-even explorer that does not extrapolate beyond measured sizes.
- A read-only static analyser for Flutter projects, built on package:analyzer.
- Scripts to detect capabilities, inspect projects, create isolated workspaces, scaffold experiments, run them, validate evidence, render reports, build a gallery and propose patches without applying them.
- An offline single-file HTML report with light and dark themes and three explanation depths.
- Six laboratories with recorded evidence: state ownership, Provider subscription, keys and identity, async race, optimisation break-even and refactoring counterexample.
- Node, browser and Dart tests, including hostile-input fixtures; a packaging tool; a compatibility manifest; evaluation prompts; and documentation.
