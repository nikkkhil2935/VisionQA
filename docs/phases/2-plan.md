# Phase 2 — deterministic checks (parallel development)

Owner requested to start the next phase on 2026-12-08. Interpreted as an isolated parallel development request, consistent with the previously approved parallel Phase 1 work. This is not authorization to waive exit gates, merge, deploy, or mark Phase 0/1 complete. Branch phase-2 is stacked on unverified phase-1 snapshot 8e4d4cc0081376a339008850d64f61f5667c79b0. Reconcile the final capture evidence contract and earlier phases before integration or release.

## Requirements

PRD §10.2 and Phase 2 / FR-04: pure evidence-to-findings functions where possible; horizontal overflow (serious), covered control (serious), unintended clipped text (moderate), overlap candidate (AI review only), broken image (moderate), console errors and failed requests (minor to serious), broken internal link (serious), small tap target with WCAG 2.2 AA exceptions (moderate), axe-core contrast/labels/ARIA (mapped severity), lab LCP >2.5s and CLS >0.1 (moderate), large fixed overlay >30% of viewport (AI candidate only). No model calls in this phase. A candidate cannot count as confirmed.

## Development sequence

1. Define a strict typed evidence contract with explicit coverage status, stable element identities, coordinate units and no fabricated defaults. Unit tests before rule implementation. Begin with overflow, clipping, basic lab performance checks, broken images and internal links, only if the evidence is actually present.
2. Implement browser evidence adapters after Phase 1's manifest is stable: distinguish hidden and intentional ellipsis, scroll containers, carousel content, ancestor and descendant, intentional layering, legitimate overlays, off-screen content and actual covered controls. Add crops from bounded tile coordinates with DPR conversion and explicit missing evidence.
3. Add axe-core with pinned dependencies; map impact conservatively. Test WCAG target-size exceptions (spacing, inline, equivalent, user agent, essential). Distinguish lab metrics unavailable vs passed; instrument before navigation. Link checking must inherit Phase 1 security/scope/cap rules, never follow arbitrary URLs or make side-effecting requests. Do not perform network probes in pure rules.
4. Fingerprint rule, normalized URL, viewport and stable element identity; separate cross-viewport grouping identity to preserve per-viewport occurrences and suppression semantics. Deterministic sort, avoid leaking URL secrets and avoid ephemeral text IDs.
5. Positive, negative and tricky legitimate fixture for each rule, JSON snapshots, reproducible fingerprints. Keep existing Phase 0/1 tests. Validate complete evidence vs partial data; missing checks explicitly unevaluated, not pass. Review each finding on ten authorized real sites, <15% wrong and <10s added checks per page check. No real-site testing while capture isolation unresolved. No Phase 2 completion until all PRD exit gates and previous phase gates pass.

Initial scope: pure rule core on synthetic inputs, independent of live capture. Do not claim the complete detector or actual site validation from unit tests.
