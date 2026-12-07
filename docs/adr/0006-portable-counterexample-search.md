# 6. Search for counterexamples with a portable seeded generator

Status: accepted, 6 December 2026

## Context

Passing examples do not establish that a refactor is equivalent. Random search helps, but a failure must be reproducible from the recorded seed, in Dart and when the engine re-checks evidence. `dart:math` `Random` does not promise the same sequence across SDK releases.

## Decision

The probe and the engine share a 32-bit xorshift generator with fixed reference values tested on both sides. Searches try boundary cases first, then seeded random sequences or typed draws within a declared budget, stop at the first divergence and minimise it with delta debugging (sequences) or `shrinkInt` toward zero (integers). The minimal sequence or value becomes a generated regression test, which `run.mjs` executes against every variant in the workspace.

## Consequences

- A clean search is reported as bounded by its budget, never as proof of equivalence.
- Property-based testing packages such as glados were not used, because the generator must be reproducible outside Dart.
