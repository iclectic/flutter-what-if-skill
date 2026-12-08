# 7. The report replays a record; it does not run Flutter

Status: accepted, 8 December 2026

## Context

The specification asked for an interactive workspace. The report already replays traces, contracts, graphs, source and a re-run command builder. Running the experiment itself inside the HTML file would mean compiling Flutter (or hosting a server that does) and relaxing the Content Security Policy that forbids network access.

## Decision

The single-file report stays a recording viewer. Changing sizes, lookups or samples rewrites `node scripts/run.mjs --lab …` and does not interpolate. Live execution stays in `scripts/run.mjs` and `flutter test`, which the agent runs in an isolated copy of the project.

## Consequences

- The report continues to open from disk with `connect-src 'none'`.
- Unmeasured sizes are named, never estimated.
- Widget-test rebuild and debug-paint counts remain the lab evidence for rendering; profile-mode UI/raster times are attached only when a real capture is supplied.
