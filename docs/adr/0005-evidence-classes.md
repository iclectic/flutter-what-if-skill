# 5. Label every claim with an evidence class and never extrapolate

Status: accepted, 6 December 2026

## Context

Explanations mix things that were observed, measured, read in documentation, inferred from source or merely expected. Readers need to know which is which, and benchmark curves invite extrapolation.

## Decision

Claims carry one of seven classes: Theoretical, Documented, Simulated, Statically inferred, Experimentally observed, Benchmark measured or Inconclusive. Intervention-graph edges carry their own evidence type, and unresolved edges must state what would resolve them. Framework behaviour that an explanation depends on is backed by a `[claim:id]` test. Break-even points are located only between measured sizes, and benchmark comparisons are made only when the variants' operating checksums match.

## Consequences

- Reports sometimes say "no precise break-even established" or "inconclusive", which is the honest answer.
- Adding a lab means writing claim tests as well as variants.
