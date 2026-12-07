# 3. Render evidence as one offline HTML file that treats content as text

Status: accepted, 6 December 2026

## Context

Reports are shared as files, opened offline and contain text taken from untrusted projects: source, test names, labels and trace output.

## Decision

`report.mjs` inlines modules (through an import map of `data:` URLs), styles and the font into one file. Records are embedded as JSON with `<`, `>`, `&`, U+2028 and U+2029 escaped. The view builds the DOM with text nodes only, renders links only for `https:` and in-page fragments, and the page's Content Security Policy is `default-src 'none'` with only inline styles, `data:` modules, fonts and images allowed.

## Consequences

- No network access, analytics or third-party scripts; the report works from disk.
- Hostile-input tests render payloads in every field and fail on any script execution, dialog or request.
- Files are larger than a hosted app would need; records over 25 MB are refused.
