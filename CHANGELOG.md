# Changelog

All notable changes to this project are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Architecture decision reports: `scripts/decision-report.mjs` writes a markdown ADR from an evidence record. The report can copy and download the same document.
- Runtime capture plans (`scripts/capture-plan.mjs`) and attaching a DevTools snapshot to a record (`scripts/attach-devtools.mjs`) without changing traces or outcomes.
- Architecture comparison laboratory: the same cart badge in Provider 6.1.5+1, Riverpod 3.5.0 and Bloc 9.1.2. Switching library while watching the whole cart is no meaningful improvement; narrowing the subscription is a verified improvement in all three.
- Rebuild and rendering laboratory: const children skip the parent update, extraction without const adds rebuilds, RepaintBoundary does not skip `build()`, and ListView.builder builds a window. Paint and raster cost are not measured.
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
