# VisionQA

A visual quality assurance engine: give it a website URL and receive an evidence-based QA report. See [the complete PRD](docs/PRD.md).

**Current stage:** Phase 0 feasibility spike. No public auditing service yet.

## Local setup

Use Node 22 and pnpm 10.11.0. From the repository root:

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
pnpm lint
pnpm typecheck
pnpm test
pnpm test:integration
pnpm fixtures:generate
```

The generator writes synthetic page screenshots, overlapping viewport tiles, SHA-256 hashes and labels to `artifacts/fixtures`. Open the PNGs to review every planted defect. Labels are generated from the controlled mutation, not model predictions; manual review is still required.

## Live experiment

Configure `GEMINI_API_KEY` as an environment variable or GitHub Actions secret. Do not commit it. Only synthetic fixtures are sent to Google.

```sh
pnpm decisions:smoke artifacts/fixtures/landing-0-desktop-clean.png
pnpm eval
```

The runner compares medium/high resolution, two question wordings and full/overlapping tiled images. It chooses a threshold and variant on tuning data, then evaluates that choice on held-out groups. Each failed call is explicitly recorded; the gate fails if data are incomplete. It caps planned requests at 3000. Costs are paid-tier equivalents, not invoice amounts. The live experiment may consume substantial quota and take time.

Artifacts include `requests.json` and `summary.json`. See [Phase 0 plan](docs/phases/0-plan.md) and [Phase 0 report](docs/phases/0-report.md). Do not proceed to Phase 1 until the exit gate is independently verified.

Official API references: https://aistudio.google.com/docs/decisions-api and https://aistudio.google.com/docs/pricing#gemini-decision.
