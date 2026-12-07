# Implementation record

The state of version 0.2.0 against the original specification, as of 7 December 2026. **Complete** means implemented and exercised by automated tests or recorded runs in this repository. **Partial** means part of the requirement is implemented and the rest is described. **Unverified** means implemented or documented but not checked in a real environment. **Planned** means not started.

Environment used: Linux x64, Flutter 3.50.2, Dart 3.14.2, Node.js 22.23.5, Google Chrome through Playwright 1.65.2. Recorded labs pin provider 6.1.5+1, flutter_riverpod 3.5.0, flutter_bloc 9.1.2 and bloc 9.2.3.

## Complete

| Area | Evidence |
| --- | --- |
| Skill entry point, 17-step workflow, seven modes and reference guides | `flutter-what-if/SKILL.md`, `references/`; links checked by `tools/package.mjs --check` |
| Structured hypotheses (variables, confounders, acceptance and falsification) | Experiment schema; rendered in every lab |
| Behavioural Contract Engine with five statuses and semantic difference reports | `experiment-engine/contracts.mjs`, `analyse.mjs`; `tests/engine/contracts-outcome.test.mjs` |
| Counterfactual variants with declared variables, attribution and costs | All nine labs; schema and validator |
| Outcome classification for variants and experiments, including "original preferable" | `outcome.mjs`; break-even and typed-property labs conclude the original is preferable |
| Intervention graph with evidence types and unresolved edges | `graph.mjs`, claim tests linked from edges; SVG export |
| Counterexample search: boundary cases, seeded random sequences, async completion orders, minimisation and regression-test generation, verified against each variant | Probe `search.dart`; async-race and refactoring labs; `run.mjs` regression verification |
| Typed property generators and shrinking, identical in Dart and Node | `probe/lib/src/generate.dart`, `experiment-engine/generate.mjs`; `tests/engine/generate.test.mjs`; probe tests for `shrinkInt` / `searchProperty` |
| Automatic widget instrumentation | `Recorder.installAutoHooks` using `debugOnRebuildDirtyWidget` and `debugOnProfilePaint`; typed-property lab never calls `WhatIf.build` |
| Break-Even Explorer without extrapolation, with bootstrap intervals and checksum-gated comparisons | `stats.mjs`, `benchmark.mjs`; break-even lab measured with AOT executables |
| Trade-off Explorer with Pareto front, measured and assessed dimensions labelled separately, user weights | `pareto.mjs`, `tradeoffs.mjs` |
| State ownership, setState scope, Provider, keys and async experiment families | Labs 1 to 4 with 20 claim tests |
| State-management library comparison | Lab 7: Provider, Riverpod and Bloc, pinned versions, six claim tests; switching library without narrowing the subscription is no meaningful improvement |
| Rebuild and rendering experiments | Lab 8: const, extraction without const, RepaintBoundary, ListView.builder; eight claim tests including debug-mode paint counts. const skipped build and still painted; RepaintBoundary rebuilt and recorded no row paint on toggle |
| Typed property-search laboratory | Lab 9: truncating versus round-half-up; original preferable; shrunk counterexample `1 × 1p at 1% off` |
| Nine laboratories with recorded evidence | `assets/recorded/`; `npm run validate` |
| Read-only static analysis with located findings | `analysis/`, 12 Dart tests; hostile-project test; Riverpod and Bloc findings suggest the architecture lab |
| Isolation, fingerprinting of the original, offline dependency resolution, timeouts | `experiment-engine/node/`, `scripts/run.mjs`, `scripts/isolate.mjs`; tests |
| Experiment scaffolding and patch proposal outside the project | `new-experiment.mjs`, `patch.mjs`; scaffold verified end to end with `flutter test` and `run.mjs`; patches applied with `git apply` in tests |
| Evidence provenance with seven classes, source hashes and strict re-validation | `validate.mjs --strict`; tamper tests |
| Offline single-file report: light and dark themes, three depths, replay with play, pause, step and scrub, side-by-side comparison, divergence highlighting, diff and JSON export, reproduction commands, a re-run command builder that does not interpolate, element tree, presentation mode, property-search view | `assets/report/`; browser tests |
| DevTools Performance import labelled by profile-build flag | `scripts/import-devtools.mjs`; attach without recomputing outcomes; `tests/tools/devtools.test.mjs`; fixture `fixtures/devtools/performance-snapshot.json` |
| Chrome-format timeline import | `scripts/import-timeline.mjs`; fixture `fixtures/devtools/startup-timeline.json`; empty traces throw instead of inventing frames |
| Profile-mode capture script | `scripts/profile-run.mjs`; refuses to invent timings when Flutter, a device, the Linux toolchain or Frame events are missing |
| Linux desktop profile-mode startup capture | `fixtures/devtools/linux-desktop-profile-startup.json`: `flutter run --profile --trace-startup` of a 32-item ListView harness on linux-x64. Named Frame events are copied; UI/raster splits were absent. Flutter `start_up_info.json` startup summaries are copied. Not a physical device and not a built-in laboratory workload |
| Architecture decision reports | `experiment-engine/decision.mjs`, `scripts/decision-report.mjs`; break-even report is Rejected / original preferable |
| Runtime capture plans | `scripts/capture-plan.mjs`; does not invent devices or frame times |
| Untrusted content kept inert in reports and the gallery | Security and browser tests with payloads in every field |
| Responsive layouts without horizontal overflow at 1440, 834 and 390 pixels in both themes | Browser screenshot test |
| Body-text contrast of at least 4.5:1 in light and dark themes | Browser test against computed `--ink`, `--muted` and `--paper` |
| Automated accessibility audit of the full report tree | Chromium axe-core run against WCAG 2 A and AA on every recorded laboratory in both themes |
| Static gallery for GitHub Pages | `scripts/gallery.mjs`; browser test |
| Packaging: clean folder and deterministic ZIP; compatibility manifest | `tools/package.mjs`; packaging tests |
| README, contributing guide, changelog, licence, notice, architecture notes and decision records | Repository root and `docs/` |

## Partial

| Area | What exists | What is missing |
| --- | --- | --- |
| Runtime investigation mode | Capability detection, a capture plan, DevTools import, timeline import, `profile-run.mjs`, and a Linux desktop startup capture of a 32-item ListView harness | A profile-mode timeline from a physical device attached to a built-in lab |
| Interactive workspace | Replay of recorded traces, build matrix, visible output, contracts, graph, source, diff, element tree, presentation mode, architecture decision download, property-search view, re-run command builder (sizes, lookups and samples rewrite the command only) | Live execution in the browser; changing sizes does not invent measurements |
| Accessibility | Keyboard operation, visible focus, reduced motion, live regions, labelled controls, 4.5:1 body-text contrast, axe-core WCAG 2 A/AA audit of the full tree in Chromium | Screen reader testing |
| Maintenance | Read-only update check, manual maintenance workflow, documented agent workflows | Automated monitoring of agent documentation and the Agent Skills specification |
| Rendering cost | Widget-test build counts and debug-mode paint counts for const, extraction, RepaintBoundary and ListView.builder | Layout, paint and raster timings in profile mode on a device |

## Unverified

- Installing and invoking the skill in Cursor, Codex, Claude Code, Claude web and desktop, and Grok Build. Paths follow each vendor's documentation; none was exercised here.
- The evaluation cases in `evals/`: no agent has been run against them.
- The GitHub Actions workflows: syntax was checked and the steps they run pass locally, but they have not run on GitHub. The Pages deployment has not been performed.
- Browsers other than Chromium, and operating systems other than Linux.
- Flutter and Dart versions other than 3.50.2 and 3.14.2.
- Use on large real-world projects; testing used the labs, fixtures and a scaffolded project.
- Screen-reader output of the report.
- Profile-mode frame times on a physical device.

## Planned

- Recorded evaluation results for each supported agent.
- Attaching a device profile capture to a built-in lab once one is actually recorded.
