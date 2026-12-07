# Maintenance

How the project is kept current, by people or by agents working on their behalf. Every change goes through a pull request that a maintainer reviews and merges.

## Rules for maintenance agents

- Work on a separate branch per change. Never push to `main`, merge your own pull request, publish a release, deploy the gallery or change repository settings, secrets, branch protection or workflow permissions.
- Do not turn on schedules, paid services or other remote automation. Propose them in an issue.
- Every proposed change includes the evidence it relies on: commands run and their results, tests added, source references, and known limitations. Never edit recorded observations by hand.
- Do not open pull requests that only reformat files or bump versions without re-verifying the behaviour that depends on them.

## Automated checks

| Workflow | Trigger | What it does | Permissions |
| --- | --- | --- | --- |
| `ci.yml` | Push to `main`, pull requests | Node, browser and Dart tests on the pinned Flutter release; evidence validation; packaging check | `contents: read` |
| `maintenance.yml` | Manual | Compares recorded versions with the latest Flutter, Dart and package releases (`tools/check-updates.mjs`), and runs every test on the latest stable Flutter. Reports in the job summary only | `contents: read` |
| `pages.yml` | Manual | Builds and deploys the gallery to GitHub Pages | Build: `contents: read`; deploy: `pages: write`, `id-token: write` |

Actions are pinned to commit SHAs. Recommended repository settings: protect `main`, require the CI checks and one review, and require approval for the `github-pages` environment.

## Workflows

### Research

Triggered by a new Flutter, Dart or package release, a change to the Agent Skills specification or an agent's skill documentation, or community feedback.

1. Run `node tools/check-updates.mjs` and read the release notes for the components that changed.
2. List which `[claim:…]` tests, labs, analyser findings or installation instructions could be affected, with links.
3. Open an issue with the findings. Do not change code in this step.

### Implementation

1. Branch from `main`. Change one thing.
2. Update code and tests together. For new framework behaviour, add a claim test first.
3. If engine output changes, regenerate `analysis` blocks with `scripts/analyse.mjs --write` and explain why in the pull request.
4. Update `CHANGELOG.md` under *Unreleased*.

### Technical verification

1. Run `npm test`, `npm run test:browser`, `npm run test:dart`, `npm run validate` and `npm run package:check`.
2. To verify a new Flutter or package version, re-run each affected lab with `scripts/run.mjs --lab <id>` on that version, compare outcomes with the recorded ones, and only then update `compatibility.json` and the recorded evidence.
3. For agent compatibility, install the packaged skill in the agent, run the cases in `evals/` and record real results under `evals/results/`.

### Visual quality

1. Run the browser tests with `WHAT_IF_SCREENSHOTS` set and review every lab at desktop, tablet and mobile widths in both themes.
2. Check keyboard navigation, focus visibility, reduced motion and contrast.
3. Regenerate documentation images with `npm run screenshots` only when the report's appearance changed on purpose.
