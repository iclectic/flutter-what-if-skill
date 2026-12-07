# Workflow

Seventeen steps from a question to evidence. Each step names what to produce and when to stop. Skip steps only when the mode makes them irrelevant (a guided answer needs no workspace), and say which steps were skipped.

## Frame

**1. Restate the question.** Write it as a what-if about one change: "What would happen if `pagesRead` lived in `PagesPanel` instead of `SessionScreen`?" Note the decision it informs (adopt, reject, investigate further) and anything the user already believes.

**2. Detect capabilities.** Run `node scripts/detect.mjs --project <app>`. It reports Flutter and Dart versions, Chrome, temporary space, state-management packages with their locked versions, and whether the project has uncommitted changes. It installs nothing. Add `--devices` only when a device matters; it runs `flutter devices`.

Stop and switch to source-analysis or guided mode when Flutter is missing. Do not install SDKs or packages without the user's approval.

**3. Inspect read-only.** Run `node scripts/inspect-project.mjs <app> --summary` (needs Dart). It parses `lib/`, never resolves or runs anything, and suggests labs. Its findings are leads with a confidence level, not conclusions. See [project-analysis.md](project-analysis.md).

**4. Locate the code path.** Read the relevant files directly. Identify the state owner, who calls `setState` or notifies, which widgets depend on what (`watch`, `select`, `InheritedWidget`), keys and list identity, `await` points and what runs after them, and lifecycle hooks. Quote exact lines with paths; never invent a line reference.

## Design

**5. Hypothesis.** Fill every field in [hypothesis.md](hypothesis.md): statement, intervention, expected result, independent, dependent and controlled variables, confounders, acceptance and falsification criteria. Mark whether the user stated it or you generated it.

**6. Contracts.** Decide what must not change and how it will be observed. Mark essential contracts. A variant that breaks an essential contract the original keeps is a regression whatever it gains. See [contracts.md](contracts.md).

**7. Mode and reference lab.** Choose from the table in `SKILL.md`. Run `node scripts/run.mjs --list` and open the closest recorded lab (`node scripts/report.mjs --lab <id>`) as a worked example and comparison.

**8. Counterfactuals.** Design the baseline and one variant per variable. Include the user's proposal, the strongest plausible alternative, and a variant expected to fail when that sharpens the explanation. See [counterfactuals.md](counterfactuals.md).

## Build

**9. Workspace.** `node scripts/isolate.mjs --project <app> --into <empty dir outside the project>`. The copy excludes `.git`, `.dart_tool`, `build` and symbolic links, rewrites relative path dependencies to absolute ones, adds `what_if_probe` as a dev dependency, and records a fingerprint of the original. Uncommitted changes are copied, never modified.

**10. Scaffold.** `node scripts/new-experiment.mjs --id <id> --title <title> --question <question> --variants <baseline>,<candidate>… --workspace <workspace> --project <app>` writes the experiment file, a variants library and a test. It refuses to overwrite files or to write inside the project.

**11. Workloads and instrumentation.** Copy the code under test into one file per variant so they differ only in the intervention. Add `WhatIf.build(context, 'Label')` at the top of each `build` you want counted, `WhatIf.lifecycle(this, 'initState')` (and `didUpdateWidget`, `dispose`) in States, and `WhatIf.effect('name', {...})` for side effects such as analytics or requests. When the widget cannot be edited, pass `autoInstrument: true` and `watch: {'MyWidget'}` to `runWorkload`; rebuilds and debug-mode paints of those types are recorded without `WhatIf.build`. Those paints are not frame times. Express the user's actions as `Interaction`s with ids that match the experiment file. `observe` returns what the user can see (`visibleText()`) and any oracle values.

Keep workloads identical across variants. Use the same seed for generated input. Pump the same number of frames.

**12. Claims.** For every framework behaviour the explanation relies on, add a test named `[claim:some-id] …` that asserts that behaviour directly, and reference it from a graph edge with `"evidence": "test", "claim": "some-id"`. A claim whose test fails turns the edge red in the report.

## Run

**13. Validate and execute.** `node scripts/validate.mjs <experiment.json>`, then, with the user's permission to execute their code, `node scripts/run.mjs --experiment <experiment.json> --package <workspace> --out evidence.json`. The runner copies the workspace again, resolves dependencies offline (`--allow-network` only with approval), runs the experiment's test with traces enabled, verifies generated regression tests, runs any declared benchmark, checks the original's fingerprint afterwards, and writes one evidence record. If Flutter is missing it writes a not-executed record and exits with status 2.

**14. Counterexamples.** If any variant is claimed to be equivalent, search for a sequence or a typed value that separates it from the baseline before reporting equivalence. See [counterexamples.md](counterexamples.md). Use `searchProperty` with `shrinkInt` for numeric inputs. Report the search budget with any "not found".

**15. Measurements.** Counts of builds, lifecycle events and debug-mode paints are deterministic in tests. Time is not: use the benchmark harness, or a profile-mode capture on a device or desktop target, and follow [benchmarking.md](benchmarking.md). Never derive timings from source or from debug-mode tests. If the user supplies a DevTools Performance JSON export, convert it with `node scripts/import-devtools.mjs --in snapshot.json` and attach the artefact; do not treat a debug or unspecified snapshot as Benchmark measured. To attempt a capture here, `node scripts/profile-run.mjs --out timeline.json`. If it cannot run, it writes no frames.

## Decide

**16. Compare.** The engine classifies each variant (see [evidence.md](evidence.md)) and writes a conclusion. Check the semantic difference report for the first step where each variant diverged, the trade-off table, and the Pareto front. Subjective assessments stay labelled as assessments.

**17. Report and patch.** `node scripts/report.mjs --evidence evidence.json --out what-if-report.html` produces one offline HTML file. `node scripts/decision-report.mjs --evidence evidence.json --out decision.md` writes an architecture decision report that copies the engine's conclusion and does not invent one. For runtime-investigation, start with `node scripts/capture-plan.mjs --project <app> --devices`; attempt `node scripts/profile-run.mjs --out timeline.json` when a desktop or device target is listed; attach a user-supplied DevTools snapshot with `node scripts/attach-devtools.mjs --evidence evidence.json --in snapshot.json --write` (this does not recompute outcomes). Summarise for the user as described in `SKILL.md`. If they want to adopt a variant, `node scripts/patch.mjs --project <app> --file lib/x.dart --candidate <workspace>/lib/…/variant.dart --out change.patch` writes a patch outside the project. Apply it only after they explicitly authorise it, and only if the file has no uncommitted changes they have not accounted for.

## Stop conditions

- The question needs a capability the machine lacks: say which, offer the guided or source-analysis answer, and give the command that would produce evidence.
- The user declines execution: stay in source-analysis mode and label everything as statically inferred or documented.
- A variant cannot be built without changing several variables: either split it or record the attribution limit.
- Results are inconclusive: report them as inconclusive with what would resolve them.
