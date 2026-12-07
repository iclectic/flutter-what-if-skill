# Implementation record

The state of version 0.1.0 against the original specification, as of 7 December 2026. **Complete** means implemented and exercised by automated tests or recorded runs in this repository. **Partial** means part of the requirement is implemented and the rest is described. **Unverified** means implemented or documented but not checked in a real environment. **Planned** means not started.

Environment used: Linux x64, Flutter 3.50.2, Dart 3.14.2, Node.js 22.23.5, Google Chrome through Playwright 1.65.2. Recorded labs pin provider 6.1.5+1, flutter_riverpod 3.5.0, flutter_bloc 9.1.2 and bloc 9.2.3.

## Complete

| Area | Evidence |
| --- | --- |
| Skill entry point, 17-step workflow, seven modes and reference guides | `flutter-what-if/SKILL.md`, `references/`; links checked by `tools/package.mjs --check` |
| Structured hypotheses (variables, confounders, acceptance and falsification) | Experiment schema; rendered in every lab |
| Behavioural Contract Engine with five statuses and semantic difference reports | `experiment-engine/contracts.mjs`, `analyse.mjs`; `tests/engine/contracts-outcome.test.mjs` |
| Counterfactual variants with declared variables, attribution and costs | All eight labs; schema and validator |
| Outcome classification for variants and experiments, including "original preferable" | `outcome.mjs`; break-even lab concludes the original is preferable |
| Intervention graph with evidence types and unresolved edges | `graph.mjs`, claim tests linked from edges; SVG export |
| Counterexample search: boundary cases, seeded random sequences, async completion orders, minimisation and regression-test generation, verified against each variant | Probe `search.dart`; async-race and refactoring labs; `run.mjs` regression verification |
| Break-Even Explorer without extrapolation, with bootstrap intervals and checksum-gated comparisons | `stats.mjs`, `benchmark.mjs`; break-even lab measured with AOT executables |
| Trade-off Explorer with Pareto front, measured and assessed dimensions labelled separately, user weights | `pareto.mjs`, `tradeoffs.mjs` |
| State ownership, setState scope, Provider, keys and async experiment families | Labs 1 to 4 with 20 claim tests |
| State-management library comparison | Lab 7: Provider, Riverpod and Bloc, pinned versions, six claim tests; switching library without narrowing the subscription is no meaningful improvement |
| Rebuild and rendering experiments | Lab 8: const, extraction without const, RepaintBoundary, ListView.builder; five claim tests. Paint and raster cost remain unmeasured |
| Eight laboratories with recorded evidence | `assets/recorded/`; `npm run validate` |
| Read-only static analysis with located findings | `analysis/`, 12 Dart tests; hostile-project test; Riverpod and Bloc findings suggest the architecture lab |
| Isolation, fingerprinting of the original, offline dependency resolution, timeouts | `experiment-engine/node/`, `scripts/run.mjs`, `scripts/isolate.mjs`; tests |
| Experiment scaffolding and patch proposal outside the project | `new-experiment.mjs`, `patch.mjs`; scaffold verified end to end with `flutter test` and `run.mjs`; patches applied with `git apply` in tests |
| Evidence provenance with seven classes, source hashes and strict re-validation | `validate.mjs --strict`; tamper tests |
| Offline single-file report: light and dark themes, three depths, replay with play, pause, step and scrub, side-by-side comparison, divergence highlighting, diff and JSON export, reproduction commands, element tree, presentation mode | `assets/report/`; browser tests |
| DevTools Performance import labelled by profile-build flag | `scripts/import-devtools.mjs`; attach without recomputing outcomes; `tests/tools/devtools.test.mjs`; fixture `fixtures/devtools/performance-snapshot.json` |
| Architecture decision reports | `experiment-engine/decision.mjs`, `scripts/decision-report.mjs`; break-even report is Rejected / original preferable |
| Runtime capture plans | `scripts/capture-plan.mjs`; does not invent devices or frame times |
| Untrusted content kept inert in reports and the gallery | Security and browser tests with payloads in every field |
| Responsive layouts without horizontal overflow at 1440, 834 and 390 pixels in both themes | Browser screenshot test |
| Static gallery for GitHub Pages | `scripts/gallery.mjs`; browser test |
| Packaging: clean folder and deterministic ZIP; compatibility manifest | `tools/package.mjs`; packaging tests |
| README, contributing guide, changelog, licence, notice, architecture notes and decision records | Repository root and `docs/` |

## Partial

| Area | What exists | What is missing |
| --- | --- | --- |
| Runtime investigation mode | Capability detection, a capture plan, DevTools import and attach | Live `flutter run --profile` from this skill; a real device timeline attached to a built-in lab |
| Runtime instrumentation | Explicit probe calls in widget tests; parent-linked element trees of instrumented widgets | Automatic instrumentation of user widgets |
| Interactive workspace | Replay of recorded traces, build matrix, visible output, contracts, graph, source, diff, element tree, presentation mode, architecture decision download | Live execution in the browser; changing workload parameters in the report (it gives the command to re-run instead) |
| Accessibility | Keyboard operation, visible focus, reduced motion, live regions, labelled controls, tested in Chromium | Automated accessibility audit, screen reader testing, contrast measurement |
| Property and metamorphic generators | Invariants and structural relations are checked as property contracts over the declared workloads and the minimised counterexample workload | A general-purpose generator of typed inputs for property-based search |
| Maintenance | Read-only update check, manual maintenance workflow, documented agent workflows | Automated monitoring of agent documentation and the Agent Skills specification |
| Rendering cost | Widget-test build counts for const, extraction, RepaintBoundary and ListView.builder | Layout, paint and raster timings in profile mode |

## Unverified

- Installing and invoking the skill in Cursor, Codex, Claude Code, Claude web and desktop, and Grok Build. Paths follow each vendor's documentation; none was exercised here.
- The evaluation cases in `evals/`: no agent has been run against them.
- The GitHub Actions workflows: syntax was checked and the steps they run pass locally, but they have not run on GitHub. The Pages deployment has not been performed.
- Browsers other than Chromium, and operating systems other than Linux.
- Flutter and Dart versions other than 3.50.2 and 3.14.2.
- Use on large real-world projects; testing used the labs, fixtures and a scaffolded project.

## Planned

- Profile-mode frame timing on a device, attached as Benchmark measured evidence.
- Recorded evaluation results for each supported agent.
