# Phase 0 — Foundations and feasibility spike

Status: awaiting plan approval. Source of truth: [PRD](../PRD.md), sections 8, 10, 20–22 and 27. Do not begin Phase 1 until this phase passes its gate.

## Scope and ordered commits

1. Foundations: pnpm workspace, pinned Node/pnpm and lockfile, strict TypeScript, ESLint, Prettier, Vitest, Playwright, GitHub Actions. Keep all secrets out of the repository; provide an example environment file and validate only the Phase 0 inputs at this stage.
2. Tests first: define fixture types, mutation contracts, dataset manifest, metric calculation tests, recorded response parsing and integration tests before implementing the corresponding functionality.
3. Build five deterministic local fixture pages: landing, product, cart, checkout form and article. Implement seven independent mutations: overlap, clipping, removed stylesheet, blocking modal, low contrast, mobile overflow and placeholder text. No external assets or third-party requests.
4. Generate labelled screenshots with Playwright at the three PRD viewports. Use at least 60 unique screenshots, at least 30 clean, with positive and negative examples for each of the four gate defects; target 15 clean scenarios across three viewports (45 clean) and 45+ broken examples. Vary content and geometry deterministically. Keep labels independent of model answers, ensure each image is visually inspected and record seed, fixture, mutation, viewport, capture version and hashes. Include full-page and overlapping viewport tiles as experimental variants, not independent labelled examples.
5. Implement the minimal Google GenAI Decisions API adapter and single-call smoke script using the official SDK/API contract, with a real key only via environment variable or GitHub Actions secret. Validate answer and usage shapes; record actual elapsed time and input tokens, and calculate estimated API cost using verified pricing. Handle unavailable or rejected calls explicitly. Never log credentials or fabricate responses.
6. Implement a repeatable spike comparing medium/high resolution, tiles/full-page and two question wordings. Use independent tuning and held-out groups split by base scenario to avoid leakage from near-duplicate captures. Compute confusion matrices, precision/recall, support, thresholds and request metrics; record failures separately as not evaluated. Choose thresholds on tuning only; report held-out results. No customer content or public URL crawling in Phase 0.
7. Run lint, typecheck, unit and browser integration tests in CI, plus local screenshot reproducibility and visual review. Run the live spike when a valid Gemini key is configured. Write phase report with actual command output, measured metrics, failures and per-question go/pivot decisions. Merge and tag only after all gate criteria pass or the PRD's explicit pivot is documented and validated.

## Tests and acceptance criteria

| Check | Required evidence |
| --- | --- |
| Fresh clone | CI installs from committed lockfile and passes lint, typecheck, test, test:integration |
| Fixture injector | All seven mutations have tests; repeat screenshot generation has identical output in pinned browser environment |
| Dataset | >=60 labelled examples, half clean; every planted defect visually inspected; counts and labels auditable |
| AI feasibility | Each of overlap, clipping, broken layout, blocking popup has a threshold with precision >=0.75 and recall >=0.70; report held-out support and coverage |
| Cost and latency | Actual input tokens and elapsed request latency recorded; cost computed from verified tariff, not a fabricated measurement |
| Go/pivot | Explicit decision per gate question; failing questions require documented generative-model fallback and validation before progressing |
| Manual verification | Inspect screenshots and try smoke command; document results |
| Final | Phase report, green CI, no weakened tests; merge phase-0 and tag phase-0-complete only after passing |

## Boundaries and blockers

- No production capture service, SSRF guard, web application, billing or GitHub App implementation yet; these belong to later phases.
- A Gemini API key with access to the required model and sufficient quota is necessary for live feasibility measurements. Add it as a repository Actions secret named GEMINI_API_KEY, never as a commit or issue.
- SDK/model availability and pricing must be checked against official documentation before implementation; any differences from the PRD must be reported rather than guessed.
- The exact fixture counts, grouped split and tool versions are implementation choices, not changes to the PRD minimum requirements.
- Approval of this plan is required by PRD section 27 before coding starts.
