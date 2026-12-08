# Phase 0 report — deterministic verification passed; live gate pending

Plan approved by the repository owner. Phase 1 is blocked.

## Implemented
- Workspace configuration, strict TypeScript, lint/format and unit/integration tests.
- Five synthetic page types, seven deterministic mutations and a 90-scenario generator (45 clean and 45 mutated, confirmed in CI).
- Gemini Decisions v1beta adapter, smoke script, probability parser and cost formula.
- Factorial experiment: resolution, representation and wording; grouped tuning/held-out split, metrics and gate logic.

Official contract verified 2026-12-08: https://aistudio.google.com/docs/decisions-api (SDK >=3.2, typed noul values and usage); https://aistudio.google.com/docs/pricing#gemini-decision ($0.10/1M paid input tokens, zero output charge).

## Gate status
| Criterion | Status |
| --- | --- |
| Fresh clone CI and dependency lock | PASS — run 48034916245 |
| Screenshot generation and reproducibility | PASS — 90 examples generated; repeat image hashes matched in integration tests |
| Manual review of labelled images | Pending |
| Four questions reach precision >=0.75 and recall >=0.70 | Not evaluated |
| Actual request tokens, latency and cost | Not evaluated |
| Go/pivot decision | Deferred pending real data |

Local npm registry resolution failed with EAI_AGAIN; pnpm is not installed in the local sandbox. No Gemini key was available in that environment. CI execution is required to validate the implementation. No synthetic model answers have been used as live evidence.

No merge or completion tag until every gate is satisfied.

## CI repair log (8 December 2026)

- Run 48034408044: frozen lockfile install succeeded; ESLint succeeded; Prettier rejected three TypeScript files; downstream tests skipped.
- Run 48034774037: frozen lockfile install succeeded; formatting now passes for two of the three files. The only remaining formatting warning is tests/phase0.test.ts. No tests were removed or disabled; the root regression suites were added to the unit and integration scripts.
- A follow-up commit simplifies formatting of that test without changing its assertions. Its CI result must be checked before declaring the gate passed.
- Live feasibility has not been measured. Use the repository's Phase 0 workflow on branch phase-0 with live=true and GEMINI_API_KEY configured as an Actions secret. The repository connector has no workflow-dispatch or secret-management operation.

## Verified CI result

Run: https://github.com/nikkkhil2935/VisionQA/actions/runs/48034916245

Tested commit: f8070548ab9d62e23d70caab0b8797f3fc83f044.

- Frozen lockfile install, lint, formatting and typecheck: passed.
- Unit tests: 13 passed in 4 files.
- Browser integration: 2 passed in 2 files, including all 90 scenarios and repeat image hashes.
- Generator output: `{"entries":90,"clean":45,"broken":45,"browserVersion":"141.0.7390.37"}`.
- Uploaded fixture artifact ID 16155859448 (73,012,457 bytes).
- Live job skipped, not passed. No measured model precision, recall, request latency or token usage. Manual visual review is outstanding.

Phase 0 exit gate remains blocked; do not merge or start Phase 1. This documentation update records the above tested commit, not a new test run.
