# Flutter What-If Engine

Experiment before you refactor.

Suppose you are about to move some state, switch `context.watch` to `context.select`, add keys to a list or replace a linear search with a `Map`. You probably have a reason to expect it to help. This Agent Skill lets your coding agent check that expectation before you commit to the change: it builds the alternatives side by side in a copy of your project, runs the same interactions against each one, checks that the behaviour you care about has not changed, measures what was supposed to improve, and writes an offline report of what it observed.

Sometimes the answer is that the original code was better. The engine is built to say so.

![The state ownership laboratory: the question, the hypothesis and the outcome for each variant](docs/media/state-ownership-desktop.png)

## What it does

- **Turns a question into a hypothesis.** It records what will change, what should happen, what is held constant and what result would prove the idea wrong.
- **Changes one thing at a time.** Each variant differs from the original in one variable. When that is impossible, the variant says so, and its effect is not attributed to a single change.
- **Checks behavioural contracts.** Visible output, side effects, state identity, lifecycle and errors are compared step by step. Each contract ends as Passed, Failed, Not applicable, Not tested or Inconclusive, and every difference is reported with the interaction where it first appeared.
- **Looks for counterexamples.** When two versions seem equivalent, it searches boundary cases, seeded random sequences and reordered async completions for an input on which they disagree. Any failure it finds is minimised and turned into a regression test.
- **Measures only what it can.** Rebuild counts come from instrumented widget tests. Timings come from AOT-compiled benchmarks with interleaved samples and bootstrap intervals. A break-even point is reported only between sizes that were actually measured.
- **Labels every claim.** Each claim is classed as Theoretical, Documented, Simulated, Statically inferred, Experimentally observed, Benchmark measured or Inconclusive. Simulated or inferred results are never presented as measurements.
- **Leaves your code alone.** Inspection is read-only, experiments run in a copy, and a proposed change is written as a patch outside your project. Applying it is your decision.

![Contract results in dark mode, with the first semantic difference for each variant](docs/media/contracts-desktop-dark.png)

## The laboratories

Nine built-in labs ship with recorded evidence from real `flutter test` runs (Flutter 3.50.2, Dart 3.14.2, provider 6.1.5+1, flutter_riverpod 3.5.0, flutter_bloc 9.1.2, bloc 9.2.3). They are worked examples and reference points for your own experiments.

| Lab | Question | What the evidence showed |
| --- | --- | --- |
| State ownership | Should a counter's state move from the screen into the panel that displays it? | Moving it into the panel narrows rebuilds, but the count resets when the panel is removed: a behavioural regression. A parent-owned `ValueNotifier` keeps both the narrow rebuild and the state. |
| Provider subscription | `watch`, `select` or `Consumer` for a cart badge? | Selecting `items.length` is a verified improvement. Selecting a list that is mutated in place silently stops updating. |
| Keys and identity | Which key keeps expanded rows attached to the right task? | `ValueKey(id)` is a verified improvement. `ObjectKey` and `UniqueKey` reset state, and index keys behave as no key does. |
| Async race | Is a `mounted` check enough for search-as-you-type? | It stops the crash but not stale results. A counterexample search finds and minimises a four-step failure; a latest-request token passes. |
| Optimisation break-even | Does a `Map` index beat a linear scan? | At the operating point the index was about 12 times slower, so the original is preferable. It only wins at high lookup rates. |
| Refactoring counterexample | Is replacing `firstWhere` with a `Map` index equivalent? | Not when ids repeat: the map keeps the last duplicate. A first-wins index matches but declares no benefit, so the result is inconclusive. |
| Architecture comparison | Would switching this cart badge from Provider to Riverpod or Bloc reduce rebuilds? | Switching library while still watching the whole cart left unrelated badge builds at 4. Selecting the item count dropped them to 0 in Provider, Riverpod and Bloc. |
| Rebuild and rendering | Would extracting widgets, `const`, `RepaintBoundary` or `ListView.builder` stop this list rebuilding? | `const` dropped row builds on toggle from 32 to 0, but those rows still painted. Extraction without `const` rose to 64. `RepaintBoundary` stayed at 32 builds and recorded no row paint on toggle. `ListView.builder` built 16 of 32. None of these is a frame time. |
| Typed property search | Can a truncating integer cart total replace round-half-up? | No. A seeded generator found 3p at 50% off, then shrunk it to 1p at 1% off (1p rounded, 0p truncated). The original is preferable. Widgets were recorded without `WhatIf.build`. |

![Counterexample search for the async race, with the minimised sequence and the generated regression test](docs/media/counterexample-desktop-dark.png)

![The break-even explorer on a tablet, showing measured ratios with 95% intervals](docs/media/break-even-tablet.png)

![Architecture comparison: the same cart badge in Provider, Riverpod and Bloc](docs/media/architecture-desktop.png)

![Rebuild and rendering replay in dark mode, with the recorded element tree](docs/media/rendering-replay-dark.png)

Open them all without installing anything except Node.js 22 or later:

```sh
node flutter-what-if/scripts/report.mjs --recorded --out dist/labs.html
```

The report is a single HTML file that works offline, in light and dark themes, at Beginner, Developer and Internals depth. Replay includes the recorded element tree. Press `P` for presentation mode. It has no network access and no third-party scripts.

## Install the skill

The skill is the `flutter-what-if/` folder. Install a clean copy, without the Dart build caches, with the packaging tool (Node.js 22 or later):

```sh
node tools/package.mjs
```

This writes `dist/flutter-what-if/` and `dist/flutter-what-if.zip`. Copy the folder to your agent's skills directory as shown below. The agent then needs Node.js 22 or later; running experiments also needs the Flutter SDK, and static inspection the Dart SDK.

### Cursor

```sh
mkdir -p ~/.cursor/skills
cp -R dist/flutter-what-if ~/.cursor/skills/
```

Select the skill from the Agent chat slash menu, or ask for it by name. [Cursor's Agent Skills announcement](https://prod.cursor.com/changelog/2-4#skills)

### Codex and Grok Build

```sh
mkdir -p ~/.agents/skills
cp -R dist/flutter-what-if ~/.agents/skills/
```

In Codex, use `$flutter-what-if`. In the Grok Build Agents Window, type `/` and select the skill. The Grok Build terminal interface reads `~/.grok/skills` instead, so copy the folder there for that. [Codex skills](https://learn.chatgpt.com/docs/build-skills#where-codex-loads-local-skills) · [Grok Build skills](https://docs.grok.com/build/agents-window/skills) · [Grok Build terminal skills](https://docs.grok.com/build/features/skills-plugins-marketplaces)

### Claude Code

```sh
mkdir -p ~/.claude/skills
cp -R dist/flutter-what-if ~/.claude/skills/
```

Invoke `/flutter-what-if` in the Flutter project you want to investigate. To share it with a team, put the same folder in the project's `.claude/skills/`. [Claude Code skills](https://code.claude.com/docs/en/skills)

### Claude web and desktop

With **Create and edit files** enabled, open **Customize > Skills**, choose **Create skill**, then **Upload a skill**, and upload `dist/flutter-what-if.zip`. Hosted sessions usually have no Flutter SDK, so expect static analysis and the recorded labs rather than new experiments. [Custom skills in Claude](https://support.claude.com/en/articles/12512180-use-skills-in-claude)

### Update or remove

To update, pull this repository, run `node tools/package.mjs` again, delete the installed folder and copy the new one. To remove the skill, delete the installed folder, for example:

```sh
rm -rf ~/.cursor/skills/flutter-what-if
```

For Claude web and desktop, upload the new ZIP to update, or delete the skill under **Customize > Skills**.

The versions and agents each release has been checked with are listed in [`flutter-what-if/compatibility.json`](flutter-what-if/compatibility.json). Agent installs follow each vendor's documentation and are marked *documented* there, not *verified*.

## Use it

Ask in your own words, or start from one of these:

- "What would happen if I moved `selectedTab` out of `HomeScreen` and into `TabBarSection`? Experiment before changing anything."
- "Is it safe to replace this `firstWhere` with a map lookup? Look for a counterexample."
- "My cart badge uses `context.watch<CartModel>()`. Compare it with `select` and `Consumer`."
- "Would switching this badge from Provider to Riverpod reduce rebuilds?"
- "If I mark these list rows const, or wrap them in RepaintBoundary, will they stop rebuilding?"
- "Is a `mounted` check enough in `lib/search/search_screen.dart`?"
- "At what list size does indexing these products start to pay off?"
- "Is this truncating total equivalent to rounding? Search generated prices."
- "Explain keys with the built-in lab, at beginner depth."

The agent follows a 17-step workflow (see [`flutter-what-if/SKILL.md`](flutter-what-if/SKILL.md)). It asks before running your project's code, downloading dependencies or applying a change. If Flutter is not available, it says so and limits itself to static analysis, which it labels as inferred.

You can also run the pieces yourself from the skill folder:

```sh
node scripts/detect.mjs --project ~/code/my_app                  # what this machine can do
node scripts/inspect-project.mjs ~/code/my_app --summary         # read-only static findings
node scripts/isolate.mjs --project ~/code/my_app --into /tmp/what-if-ws
node scripts/run.mjs --lab keys-identity --out /tmp/keys.json    # re-run a lab
node scripts/report.mjs --evidence /tmp/keys.json --out /tmp/keys.html
node scripts/decision-report.mjs --lab break-even                # architecture decision from recorded evidence
node scripts/capture-plan.mjs --project ~/code/my_app --devices  # runtime-investigation plan, no capture yet
node scripts/profile-run.mjs --out timeline.json                 # profile-mode startup timeline on a listed desktop or device (no frames if capture fails)
```

## How results are checked

- 99 Dart tests run the probe, the labs (including 37 `[claim:…]` tests for the framework behaviour the explanations rely on) and the static analyser.
- 92 Node tests cover contract evaluation, outcome classification, statistics, diffs, scripts, DevTools import, architecture decision reports, packaging, typed generators, re-run command rewriting, profile-run honesty and report security. A fixture project with hostile source, dependencies and a test that would leave a marker if it ran confirms that inspection never executes code. Malicious payloads in every evidence field confirm that reports render them as text.
- Browser tests open each report in Chromium. They check for script errors and network requests, inert hostile content, keyboard navigation, themes, reduced motion, body-text contrast of at least 4.5:1, the Chromium accessibility tree (not a screen reader), the property-search view, debug-paint labels, that changing sizes rewrites the re-run command without touching the recorded chart, a WCAG 2 A/AA axe-core audit of the full tree, and the absence of horizontal overflow at desktop, tablet and mobile widths.
- `npm run validate` re-checks every recorded record: source hashes, run status, and outcomes recomputed from the observations.

```sh
npm install                         # Playwright and axe-core, only for browser tests and screenshots
npm test                            # Node tests
npm run test:browser                # needs Chromium (npx playwright install chromium) or CHROME_PATH
npm run test:dart                   # needs Flutter
npm run validate
```

## Repository layout

| Path | Contents |
| --- | --- |
| `flutter-what-if/` | The skill: `SKILL.md`, references, scripts, engine, report, probe, labs, analyser and recorded evidence |
| `tests/` | Node and browser tests for the engine, scripts, report and packaging |
| `fixtures/` | Malicious payloads and a hostile Flutter project for safety tests |
| `evals/` | Prompts for checking agent behaviour, including cases the skill should decline |
| `docs/` | Research notes, architecture decisions, the implementation record and screenshots |
| `tools/` | Packaging and screenshot tools |

The [implementation record](docs/implementation-record.md) lists what is complete, partial, unverified and planned.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Changes are recorded in [CHANGELOG.md](CHANGELOG.md).

## Credits and licence

The single-file report technique, the explanation depths and the skill packaging follow the approach of [Flutter State Visualiser](https://github.com/iclectic/flutter-state-visualiser-skill) (MIT). See [NOTICE](NOTICE). The report embeds Source Serif 4 under the SIL Open Font License.

[MIT licence](LICENSE)
