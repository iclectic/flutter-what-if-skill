# Research notes

Notes from the research done before building version 0.1.0, on 6 December 2026. They record what was looked at and what was concluded. They are not a complete survey; tools that were not found are not listed, and absence from this page is not a claim that nothing similar exists.

## Sources examined

### Flutter State Visualiser

[iclectic/flutter-state-visualiser-skill](https://github.com/iclectic/flutter-state-visualiser-skill) (MIT), cloned read-only and not modified.

- An Agent Skill that generates offline, single-file HTML replays of Flutter mechanisms (`setState`, the three trees, keys, `ChangeNotifier`, Provider) with Beginner, Developer and Internals depths.
- Its built-in labs are labelled simulations; recordings from widget tests and DevTools snapshots are imported as traces with capture metadata.
- Techniques adopted here: the import map of `data:` URLs with escaped embedded JSON, the explanation depths, the separation of simulated from recorded content, and the skill folder, metadata and installation layout. See [NOTICE](../NOTICE).
- The difference in purpose: the visualiser explains how one mechanism works; this project compares alternative implementations of the user's code and decides between them on evidence.

### Official Flutter and Dart skills

- [flutter/agent-plugins](https://github.com/flutter/agent-plugins) (commit `ff6d472`, 18 November 2026) and [dart-lang/skills](https://github.com/dart-lang/skills) (commit `20cd17c`, 2 December 2026).
- They cover tasks such as adding widget and integration tests, layout fixes, routing, localisation, architecture guidance, static analysis and coverage. No skill in either repository compares alternative implementations or measures rebuilds.
- The `SKILL.md` frontmatter and folder conventions used here match theirs.

### Rebuild measurement in Flutter

- Flutter DevTools has a *Count widget builds* option and rebuild statistics in the Performance view, and recommends profile mode for timing ([Use the Performance view](https://docs.flutter.dev/tools/devtools/performance)). These are interactive; they do not produce comparable records across variants.
- [flutter_build_tracker](https://pub.dev/packages/flutter_build_tracker) wraps widgets to count builds at runtime.
- Conclusion: an explicit probe inside `flutter test` gives deterministic, replayable counts per variant without a device, at the cost of instrumenting the widgets of interest. Timings are taken separately from AOT-compiled benchmarks, because debug-mode widget tests are not representative of release performance.

### Provider behaviour

- The provider documentation states that `Selector` and `select` compare with `DeepCollectionEquality` and that the selected value must be immutable or the builder may not run ([Selector](https://pub.dev/documentation/provider/latest/provider/Selector-class.html)). This became the stale-selection variant in the Provider lab and was confirmed by a claim test against provider 6.1.5+1.

### Equivalence checking for refactorings

- Recent work uses differential fuzzing to test functional equivalence of LLM-generated refactorings, and reports that a substantial share of refactorings that pass existing tests are not equivalent ([arXiv:2602.15761](https://arxiv.org/abs/2602.15761)). ChangeGuard validates changes by pairwise execution ([doi:10.1145/3715760](https://dl.acm.org/doi/full/10.1145/3715760)). These were read at the abstract level only.
- Conclusion: passing examples are not enough to call a refactor equivalent. The engine searches for counterexamples, reports the search budget, and says a clean search bounds rather than proves equivalence.
- Minimisation uses delta debugging (Zeller and Hildebrandt, *Simplifying and Isolating Failure-Inducing Input*, IEEE TSE 2002).

### Dart testing and benchmarking packages

- [glados](https://pub.dev/packages/glados) provides property-based testing with shrinking, and [benchmark_harness](https://pub.dev/packages/benchmark_harness) is the Dart team's benchmarking package.
- They were not adopted: workloads here are interaction sequences against widget trees with recorded seeds that must reproduce identically in Dart and in the Node engine, so the probe has its own small generator and minimiser. The benchmark runner needs interleaved variants and checksums of operating results, which it implements directly.

### Other skills and tools seen

- Community skills listed on skills.sh, for example `flutter-performance` (zakariaf/flutter-skills) and `flutter-expert` (jeffallan/claude-skills), give performance and architecture guidance. Their contents were not reviewed in detail.
- Writing on Provider, Riverpod and Bloc rebuild granularity describes benchmark repositories with identical workloads per approach. No tool was found that automates one-variable counterfactual comparisons of a user's Flutter code with behavioural contracts, but the search was brief.

### Agent installation paths

- Cursor loads user skills from `~/.cursor/skills` and also from `~/.agents/skills`, `~/.claude/skills` and `~/.codex/skills` according to third-party documentation; the README uses `~/.cursor/skills`.
- Grok Build's terminal interface reads `~/.grok/skills` ([Skills, plugins and marketplaces](https://docs.grok.com/build/features/skills-plugins-marketplaces)); the Agents Window reads `~/.agents/skills`, as the visualiser documents.
- Codex reads `~/.agents/skills`; Claude Code reads `~/.claude/skills` and project `.claude/skills`.

## Package versions at the time

From the pub.dev API: provider 6.1.5+1, flutter_riverpod 3.5.0, flutter_bloc 9.1.2. Only provider was available offline in this environment, so it is the only state-management package with a recorded lab.
