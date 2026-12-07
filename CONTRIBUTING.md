# Contributing

Thank you for helping. The project's value depends on its evidence being trustworthy, so most of this guide is about keeping it that way.

## Principles

- **Evidence over assertion.** A claim about Flutter or a package needs a `[claim:id]` test, pinned versions and, where possible, a link to the documentation. Unverified behaviour is labelled *Documented* or *Theoretical*, never *Experimentally observed*.
- **Never edit recorded observations.** Files in `flutter-what-if/assets/recorded/` are produced by `scripts/run.mjs`. If the engine's analysis changes, regenerate the `analysis` block with `node flutter-what-if/scripts/analyse.mjs FILE --write`. If the lab changes, re-run it. Hand-edited traces, timings or test results will not be accepted.
- **One variable per variant.** A new variant changes one thing relative to its baseline, or records `variables` and an `attribution` note.
- **The original may win.** Labs should include outcomes that do not favour the change, where that is what the evidence shows.
- **Untrusted input stays inert.** Anything derived from user source, traces or evidence is rendered as text. Do not use `innerHTML`, add network access to reports or loosen the Content Security Policy.
- **British English** in documentation, report copy and messages.

## Set up

You need Node.js 22 or later. For Dart and lab work you need Flutter (3.50.2 is the version the recorded evidence uses).

```sh
npm install                                   # Playwright and axe-core, for browser tests only
(cd flutter-what-if/probe && flutter pub get)
(cd flutter-what-if/labs && flutter pub get)
(cd flutter-what-if/analysis && dart pub get)
```

## Check your change

```sh
npm test                    # engine, report, scripts and packaging
npm run test:browser        # set CHROME_PATH or run npx playwright install chromium
npm run test:dart           # probe, labs and analyser
npm run validate            # schemas, hashes and recomputed outcomes
npm run package:check
```

For changes to the report, also run the browser tests with `WHAT_IF_SCREENSHOTS=/tmp/what-if-shots` and look at the images at desktop, tablet and mobile widths in both themes. Check keyboard navigation and reduced motion. If the documentation images are affected, regenerate them with `npm run screenshots`.

## Adding a laboratory

1. Write the experiment in `flutter-what-if/labs/experiments/<id>.json`. See `references/experiment-schema.md` and the existing labs.
2. Put the variants in `labs/lib/<id>/` and the workloads, contracts' observations and claim tests in `labs/test/<id>_test.dart`, using the probe.
3. Run `node flutter-what-if/scripts/validate.mjs` on the experiment, then `node flutter-what-if/scripts/run.mjs --lab <id> --out flutter-what-if/assets/recorded/<id>.json`.
4. Add the lab to `references/framework-behaviour.md`, `SKILL.md` and the README table, and add any new claims to `compatibility.json` if they involve a package.
5. Add tests for any engine behaviour the lab relies on.

## Pull requests

Keep each pull request to one logical change, describe what was run to check it, and list anything you could not check. Note user-visible changes under *Unreleased* in `CHANGELOG.md`.

Automated maintenance workflows may open issues or draft pull requests. They never merge their own changes, publish releases or change repository permissions; a maintainer reviews and merges.

## Reporting security problems

If you find a way for project content to execute in a generated report, for inspection to run project code, or for the scripts to write outside their intended directories, please report it privately to the maintainers rather than in a public issue.
