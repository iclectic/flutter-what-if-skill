# 2. Decide outcomes with fixed rules in a dependency-free engine

Status: accepted, 6 December 2026

## Context

An agent explaining results is tempted to call a change an improvement. The classification must be reproducible, testable and independent of the model that runs the skill. Users may also run the skill where installing npm packages is not allowed.

## Decision

Contract evaluation, outcome classification, statistics and Pareto analysis live in `experiment-engine/`, written against Node.js 22 built-in modules only. The engine's result is stored in each evidence record's `analysis` block and can be recomputed from the observations at any time; `validate.mjs --strict` does so and fails on a mismatch.

## Consequences

- The agent reports the engine's labels instead of inventing its own judgement.
- A small JSON Schema validator had to be written instead of using a library.
- Engine changes can be applied to old records without re-running experiments.
