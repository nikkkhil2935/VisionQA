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

## Remediation evaluation — run 48047975887 (8 December 2026)

Run https://github.com/nikkkhil2935/VisionQA/actions/runs/48047975887. Previous remediation run 48047366500 passed 17 unit and 3 integration tests but failed CLI fresh capture with `__name is not defined`; no live requests ran. Commit efc58fe76832824e078a1a4e58e4c4af32fada7e repaired browser callback serialization. Latest verify job passed including fresh fixture generation; smoke passed; live remediation completed all 160 scenarios and exited 1 due to failed accuracy gate. Downloaded artifact 16162364838 and independently inspected summary.json and all 160 rows in rows.json. Fresh fixture artifact 16161872178 available; manual visual review is not verified and remains a blocker.

| Question | Judge | Threshold | Held-out TP / FP / TN / FN | Precision | Recall | Decision |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Overlap | gemini-decision-1 | 0.73 | 9 / 4 / 66 / 1 | 69.23% | 90% | BLOCKED |
| Clipping | gemini-3.5-flash-lite | 0.5 | 10 / 9 / 61 / 0 | 52.63% | 100% | BLOCKED |
| Broken layout | gemini-decision-1 | 0.51 | 8 / 3 / 67 / 2 | 72.73% | 80% | BLOCKED |
| Blocking popup | gemini-3.5-flash-lite | 0.5 | 10 / 0 / 70 / 0 | 100% | 100% | PIVOT VALIDATED on synthetic set |

Each held-out question has 10 positives and 70 negatives; no missing predictions. Clipping also failed tuning (45.45% precision, 100% recall). Retry/checkpoint evidence: 320 unique logical calls, 343 attempts, 23 transient failures (22 HTTP 503 and 1 TimeoutError), all recovered; zero missing response objects. 456,453 recorded input tokens, 3,513 recorded output tokens; cumulative request elapsed 1,139,631.034 ms, mean 3,322.54 ms per attempt including failures, excluding pacing/backoff; paid-equivalent $0.1144288 (not invoice; failed-call usage unknown). Smoke separate. These synthetic metrics are not production estimates.

False-positive analysis from held-out rows: overlap confused four clipping examples; broken layout confused three overlap examples; clipping confused five overlap examples and four clean intentional-ellipsis examples. Need independent visual inspection to confirm ground truth; these are associations, not proven visual causes. Do not optimize on this now-observed holdout or reclassify labels merely to pass. Proposed next step: refine candidate geometry and explicit exclusions on tuning-only cases, use targeted image crops, compare fallback judges for overlap/broken layout if needed, retain successful popup judge, and lock a newly generated independent holdout before evaluation. No new paid evaluation initiated by this report. Phase 0 overall FAIL; no merge/tag or Phase 1 implementation.

## Hybrid v3 evaluation — run 48054536586 (8 December 2026)

Run: https://github.com/nikkkhil2935/VisionQA/actions/runs/48054536586 ; tested commit 97bf6a59716f992a8f4a6b751739552748a7ad23. Earlier run 48054401930 failed TS7022 before live calls; explicit crop path type fixed it. Latest lint/typecheck, 19 unit tests, 4 browser integration tests, and fresh fixture generation passed. Live step completed 160 scenarios but exited 1. Downloaded artifact 16166087075 and inspected summary.json and rows.json, which match logs. Fresh fixture artifact 16163639412. Each split has 80 rows, ten positives per category. Fixed binary threshold 0.5. All four questions use gemini-3.5-flash-lite with measured evidence and crops.

| Question | Hybrid tuning P/R | Hybrid held-out P/R | Held-out TP / FP / TN / FN | Missing | Decision |
| --- | --- | --- | --- | --- | --- | --- |
| Overlap | 100% / 100% | 100% / 90% | 9 / 0 / 70 / 1 | 1 | BLOCKED |
| Clipping | 100% / 60% | 100% / 60% | 6 / 0 / 69 / 4 | 1 | BLOCKED |
| Broken layout | 0% / 0% | 100% / 20% | 2 / 0 / 69 / 8 | 1 | BLOCKED |
| Blocking popup | 100% / 90% | 100% / 60% | 6 / 0 / 69 / 4 | 1 | BLOCKED |

Raw overlap tuning P/R 71.43%/100%, held-out 69.23%/90%; DOM corroboration eliminated four false positives in each split. Raw metrics identical to hybrid for other questions. One missing response (v3-checkout-heldout-overlap-0-overlap) affects all four questions; do not discard it. Clipping misses all four non-landing variant-1 nested clipping examples in each split. Broken layout misses all tuning positives and eight held-out positives; popup regressed relative to dedicated v2 fallback. These are observed associations, not causal proof.

Usage: 160 unique logical calls, 190 attempts, 31 errors (30 HTTP 503, one 429), 159 successful responses, one unrecovered. Recorded 508999 input and 6360 output tokens. Cumulative request time 933612.025 ms (~4913.75 ms per attempt), wall time 1337094.273 ms (~22.28 min), paid-equivalent USD 0.1685997, excludes unknown failed-call usage. The consolidated call count reduced versus v2 but measured cost increased. Manual review: inspected held-out clipping contact sheet (10 clean/defective pairs); intentional ellipsis and subtle ancestor truncation are difficult to distinguish at reduced preview size. This is partial visual inspection, not a completed independent full-resolution label review. Full manual review remains outstanding. No gate waived.

Next proposed direction: preserve the v2 dedicated popup judge as baseline; restore Decisions for global layout and overlap where appropriate; test narrowly scoped clipping prompts against tuning-only range/ancestor evidence; use a frozen new holdout for revised classifiers and retain explicit missing-result handling. No automatic new paid experiment, no merge/tag, no Phase 1 implementation under the existing gate agreement. Overall FAIL.
