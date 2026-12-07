# 4. Keep the user's project read-only

Status: accepted, 6 December 2026

## Context

Users may have uncommitted work, and their code, tests and build configuration may be untrusted. A tool that experiments on code can easily overwrite something or execute it unexpectedly.

## Decision

Inspection parses files without running anything and refuses to write inside the project. Experiments run in a temporary copy that skips symbolic links; the original is fingerprinted before and after, and the evidence records whether it changed. Dependencies resolve offline unless the user approves network access. Proposed changes are written as a patch outside the project, and applying it needs the user's explicit authorisation.

## Consequences

- Some projects cannot run without network access or code generation; the agent must ask, or record a not-executed result.
- Copying large projects costs time and disk space; build directories and caches are skipped.
