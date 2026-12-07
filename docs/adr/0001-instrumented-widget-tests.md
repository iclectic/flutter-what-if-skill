# 1. Observe behaviour with instrumented widget tests

Status: accepted, 6 December 2026

## Context

Comparing variants needs the same interactions replayed against each one, with builds, lifecycle events, visible output and side effects recorded per step. DevTools rebuild counts are interactive and tied to a running app, and debug-mode timings are not representative.

## Decision

Experiments run as `flutter test` widget tests. Widgets of interest call the probe's `WhatIf.build`, `WhatIf.lifecycle` and `WhatIf.effect`, and `runWorkload` writes one trace per variant and workload. Timing questions use separate AOT-compiled benchmarks.

## Consequences

- Runs are deterministic, need no device and work in CI.
- Only instrumented widgets are counted, which every trace states in its capture metadata. Framework-internal work and rendering cost are not observed.
- Variants must be written so the probe can be added in a workspace copy, never in the user's project.
