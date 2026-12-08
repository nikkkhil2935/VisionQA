# Phase 0 report — deterministic verification passed; live feasibility FAILED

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
| Four questions reach precision >=0.75 and recall >=0.70 | FAIL — overlap and broken layout pass; clipping and blocking popup fail |
| Actual request tokens, latency and cost | Recorded — 2,248 attempts, 2,761,050 reported tokens, 3,184,455.495 ms cumulative elapsed, $0.276105 paid-equivalent; incomplete due to 33 errors |
| Go/pivot decision | Recorded — keep overlap/broken layout for triage; pivot required for clipping and popup; validation pending |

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

## Live feasibility — run 48036646666 (8 December 2026)

Evidence: https://github.com/nikkkhil2935/VisionQA/actions/runs/48036646666 ; evaluated commit 493c2894035570e6aab344d247fcac95bd9c2a33. Deterministic verify job passed, smoke call passed, live spike exited 1 (gatePass false). Downloaded and inspected `summary.json` and `requests.json` from artifact 16161121169; they agree with job logs. All 720 variant rows recorded across 90 scenarios (45 clean; 28 truncated), 48 tuning and 42 held-out scenarios per variant. 33 variant rows incomplete. No manual screenshot review record was verified; image artifact 16156072998 exists but inspection remains outstanding.

| Question | Tuning-selected variant | Threshold | Held-out TP / FP / TN / FN | Precision | Recall | Decision |
| --- | --- | --- | --- | --- | --- | --- |
| Overlap | medium-b-full | 0.38 | 2 / 0 / 40 / 0 | 100% | 100% | GO (preliminary) |
| Clipping | None | None | Not evaluated at qualifying threshold | N/A | N/A | PIVOT |
| Broken layout | medium-b-full | 0.44 | 3 / 0 / 39 / 0 | 100% | 100% | GO (preliminary) |
| Blocking popup | medium-b-full | 0.82 | 2 / 0 / 38 / 2 | 100% | 50% | PIVOT |

All selected full-page held-out variants above have zero missing answers. Popup tiled variant had 100% precision and recall on its evaluated positives but four missing held-out rows; cannot pass. Clipping has no qualifying tuning threshold across all eight configurations. Independent inspection of requests.json confirms that on complete tuning configurations medium-b-full and medium-b-tiles, best precision at recall >=70% was 7.14% and 11.54% respectively. Do not tune on the already observed holdout. Positive support is very small (2–4 held-out positives per gate question), so passing scores are preliminary, not a production accuracy claim.

### Measured usage and errors
- Spike: 2,248 API attempts; 33 errors (29 RateLimitError, 4 APIConnectionError); error rate 1.468%. Recorded tokens 2,761,050; paid-equivalent cost $0.276105 at $0.10/million input tokens (not invoice, excludes unknown usage of failed attempts). Cumulative request elapsed 3,184,455.495 ms, mean 1,416.573 ms per attempt, including failures; mean recorded tokens per attempt 1,228.225. Spike wall time approximately 53 minutes. Separate successful smoke: 1,503 tokens, 1,165.587 ms, $0.0001503 paid-equivalent.
- Rate limits and connection failures invalidate affected rows; do not discard missing samples to make the gate pass.

### Remediation proposal (not implemented)
1. Preserve original results and use bounded retries with backoff/jitter, pacing, explicit rate-limit handling, checkpoint/resume and per-request status/usage; do not rerun successful identical inputs unnecessarily. Test failure paths and provenance.
2. Inspect and independently label screenshots, including clipping, intentional ellipsis and overlap cases. Add diverse fresh grouped holdout examples; report positive support, no threshold selection on held-out data.
3. Follow PRD pivot: test a structured-output generative Gemini fallback for clipping and blocking popup, with tight visual crops/DOM evidence where appropriate; keep Decisions for triage. Re-evaluate on untouched holdout and record actual cost/latency. Do not call deterministic geometry a proven AI fallback. Retain all prior tests.
4. Verify all original gate criteria, manual visual review and regression CI before merge/tag or Phase 1 implementation. Current overall gate FAIL; no merge or tag authorized by the PRD.
