# Phase 1 — capture engine: approved parallel development plan

Owner explicitly authorized parallel development on 2026-12-08. Branch phase-1 starts from the unmerged phase-0 snapshot baf714d789fc7a9f063edb6ea9e610f13838b71f to retain regression tests and shared dependencies. Phase 0 remains FAILED/open; this exception permits development only, not completion, merge, tag, public deployment, or waiver of any exit criterion. Reconcile with the eventual Phase 0 baseline before release. All Phase 1 acceptance and security gates remain mandatory.

## Scope and requirements traceability

- FR-01: public HTTP(S) only, robust URL parsing, SSRF defense covering redirects and subresources.
- FR-02: screenshots, element/DOM snapshot, console and network evidence at three viewport profiles.
- FR-03: same-origin navigation and sitemap discovery or explicit user list, maximum five pages. Domain ownership is required before crawling beyond the anonymous single-page flow. Phase 1 CLI can use an explicitly controlled/authorized test scope; actual domain verification service comes in Phase 5. Never treat a CLI option as public ownership verification.
- Deliver `pnpm capture <url>`, isolated worker image and a versioned evidence directory.
- Out of scope: deterministic defect scoring (Phase 2), model judging changes (Phase 3), reporting UI, queue, billing and production hosting.

## Architecture and boundaries

```mermaid
flowchart TD
  A[CLI and run policy] --> B[Canonical URL validation and scope]
  B --> C[Capture orchestrator]
  C --> D[Isolated Chromium context]
  D --> E[Mandatory egress proxy]
  E --> F[Validated DNS and pinned public connection]
  F --> G[Public website]
  D --> H[DOM geometry, screenshots, console, network]
  H --> I[Versioned artifact manifest]
  I --> J[Phase 2 evidence consumer]
  C --> K[Bounded same-origin discovery]
  K --> E
```

The diagram shows the request path; proxy is a separate trust boundary, not merely a browser callback. Browser and discovery traffic must use the same destination policy. Reuse the pinned Phase 0 Playwright/browser and font environment after review, rather than changing baselines during the spike.

Proposed layout (paths may be adjusted after baseline review):
- packages/capture/src/policy/{url,ip,dns,scope}.ts: pure policy plus injectable resolver.
- packages/capture/src/egress/: controlled forward proxy and connection policy; separate process/network namespace from Chromium.
- packages/capture/src/{browser,stabilize,tiles,elements,events,discover,manifest,runner}.ts: evidence pipeline.
- apps/worker/: CLI, configuration, Dockerfile, isolation profile and local test deployment.
- tests/{unit,integration}/capture/: unit contracts and isolated real browser/network tests. Extend existing Phase 0 test commands, preserving all existing tests.

## Security design (must fail closed)

1. Parse with WHATWG URL once; normalize IDNA, hostname case and IP literals (including mapped IPv6). Reject credentials, ambiguous/malformed hosts, non-HTTP(S), disallowed ports, local-only names, and all nonglobal destinations. Allow effective ports 80 and 443 only, with scheme/port pairing as the conservative initial policy. Normalize fragments for deduplication; preserve query semantics. DNS uses a controlled resolver without internal search suffixes. Validate all A/AAAA answers, including mixed public/private results; DNS failure is a blocked request, not permission to connect.
2. Maintain a reviewed, versioned IP policy grounded in IANA special-purpose registries; cover private, loopback, link-local, unspecified, shared CGNAT, multicast, reserved, documentation, IPv4-mapped and IPv6 transition/translation prefixes. Conservatively deny special-purpose ranges unless explicitly reviewed. Use a tested IP parsing library, not hand-written regex. Revalidate every new connection and dial a vetted numeric address directly; never resolve the hostname again in the dialer. Check the actual remote peer where feasible. Keep original HTTP Host and TLS SNI/certificate validation; do not disable certificate checks.
3. Use a forward proxy supporting HTTP and HTTPS CONNECT; validate the authority and port on each connection and reject malformed/conflicting authorities. For HTTPS, preserve end-to-end TLS (no MITM); a new destination requires a new vetted connection. HTTP forward requests must enforce the same policy per request. Browser callbacks are defense in depth for resource type and URL/scope policy, not the network security boundary. A proxy tunnel does not inspect encrypted URL paths. Redirects, iframes, images, scripts, fetches, popups, workers and any allowed cross-origin assets must never reach a blocked IP, even if interception misses them.
4. Enforce OS/container egress: Chromium has no direct external or internal network route except the proxy; deny alternate TCP/UDP paths, direct DNS, QUIC, WebRTC and WebSockets unless explicitly supported and tested. Proxy itself has outbound firewall restrictions and no metadata or internal service access. Browser proxy bypass settings and serviceWorkers:block are supplemental. If enforcement cannot be proven in an environment, public capture is disabled there. Run test-only local origins in a separate hermetic harness with injected policy/transport, never a production allow-private switch.
5. Run Chromium non-root with chromiumSandbox:true, compatible seccomp/user namespaces, no privileged container, no mounted Docker socket or host network, no secrets in browser environment, read-only root where practical, isolated temp files, CPU/memory/PID limits, init process and bounded shared memory. Verify actual sandbox operation in the target image. Keep worker control-plane credentials outside browser/proxy environment. Disable downloads, deny permission grants, avoid persistent profiles, close unexpected popups. No clicks, forms or authenticated journeys in this phase.
6. Cap redirects, DNS lookups, request count, concurrent connections, response/aggregate transfer, DOM size, screenshot bytes, and discovery size. Stop on deadline and classify partial/error explicitly. Never bypass bot protections or CAPTCHAs. Identify VisionQA in UA. Block analytics/ad resources by a documented versioned policy, report blocked requests without mislabeling policy blocks as site failures. Scope navigation to selected origin after explicit canonical-redirect policy; cross-origin subresources can be public-only. Test redirects separately from discovery scope.
7. Minimize captured secrets: redact sensitive query values, authorization/cookie headers and form values in logs, exclude request/response bodies, sanitize filenames, mask password/input values in screenshots where feasible, bound untrusted strings and avoid rendering captured HTML unsandboxed later. Treat screenshots and DOM as sensitive and untrusted. No uploads to public storage; artifacts private by default and subject to retention. Never log API keys or retain credentials in trace bundles.

## Capture contract

- Desktop 1440x900; tablet 820x1180; mobile 390x844 with touch enabled. Fix DPR=1 initially for CSS-pixel alignment; fixed locale/timezone, browser image and fonts. Record browser/Playwright/config versions, UA and viewport.
- Fresh browser context per page check, no shared cookies/storage. Browser per run (not cross-tenant), bounded concurrency initially one page check at a time. Attach recorders before navigation. 30-second navigation timeout and hard 90-second page-check deadline covering capture/cleanup. On timeout abort work, close context, and kill/recycle isolated browser process if closure hangs. Failures never discard completed checks.
- Wait for DOMContentLoaded, then bounded font readiness and image decode/load, scroll in bounded increments to activate lazy images, return to top, settle briefly; do not depend on networkidle. Disable CSS transitions/animations and hide caret during capture, record stabilization limitations. Infinite scroll gets capped; no consent-button clicks or anti-bot bypass.
- Capture first viewport plus viewport-height tiles at 90% vertical stride, at most six tiles per page check; record CSS coordinates, actual scroll offsets, dimensions, DPR, 10% overlap, covered region and truncation. Sticky elements can repeat; do not silently hide them. Tile count and image height must be bounded; enforce <=5 MB per image and record any permitted encoding change. Never downsample a tall screenshot as AI input; full page is optional bounded debug evidence.
- Collect visible text and interactive elements with stable selector/locator candidate, role and accessible name (browser/accessibility semantics, not just aria-label), document/viewport bounding box, overflow, z-index, visibility, frame context and relevant scroll/client sizes for later checks. Explicitly flag inaccessible frames or unsupported geometry. Evidence only, no defect judgments. Record console levels, page errors, request type, sanitized URL, method, status, duration, failure/policy-block reason and counters; distinguish HTTP errors from transport errors.
- Discovery: use the validated final origin, navigation landmarks/anchors first, bounded sitemap second, canonicalize and deduplicate, skip non-http, cross-origin, logout/destructive links and known non-page resources. No unbounded sitemap recursion, external entity resolution or unsafe fetches; enforce byte/time limits and the same proxy for sitemap retrieval. User list takes precedence and is subject to the same scope and cap. Count the seed toward the maximum of five pages. Record skipped URLs and reasons. Do not treat arbitrary third-party public sites as verified crawl scopes.
- Artifact directory: manifest.json at run root, per-page-check relative artifact paths, screenshots/tiles, elements.json, console.jsonl, network.jsonl, timing/diagnostics and optional redacted failure evidence. Manifest has schema version, run ID, original/final sanitized URL, status, check IDs, viewport/version metadata, artifact kind, size, SHA-256, dimensions, tile bounds, truncation, timing, error code, policy version. Write atomically, validate with Zod, reject path traversal and symlinks. A missing artifact is not a successful capture. No database or cloud credentials needed for CLI phase.
- PRD says retry twice with backoff/idempotency. Retry only transient capture errors within an explicitly documented run policy; no retry on policy blocks, 4xx abuse responses, unsupported URLs or cancellation. Keep attempts separate and finalize one logical page-check result. All prior phase tests remain green.

## Proposed limits (initial engineering defaults, not measured PRD metrics)

PRD fixed: 5 pages/run, 3 profiles, 30s navigation, 90s/page check, 5 MB/image, <=6 tiles. Proposed initial defaults to validate: concurrency 1, 10 redirect hops, 500 requests/check, 16 simultaneous proxy connections/check, 50 MiB total upstream transfer/check, 2 MiB sitemap XML, 50,000 DOM elements and 10,000 event records/check. On exceeding a limit, stop or mark the affected evidence incomplete; never silently drop evidence. Tune against authorized real-site tests, with a documented rationale. Phase 1 is not required to hit the full product p95/cost targets yet; collect timing for future optimization.

## Test-first implementation sequence

| Commit/task | Tests before code | Expected result |
| --- | --- | --- |
| A. URL and IP policy | table-driven normalization, protocol/port/userinfo rejection, IPv4/IPv6 categories, mixed DNS, timeout | no unsafe destination passes |
| B. Proxy and network isolation | isolated DNS/HTTP/TLS fixture, private canary with request counters, redirect/subresource cases, rebinding simulation, alternate paths and peer checks | canary receives zero requests, valid pinned public-equivalent test connection succeeds with TLS validation |
| C. Browser manager | timeout/hang, context cleanup, state isolation, fresh page, denied downloads/popups, cancellation | no orphan processes, no state carryover |
| D. Evidence capture | lazy images, long/short pages, fonts, fixed overlays, nested frames, overflow, event errors, screenshot byte cap | reproducible bounded tiles with accurate metadata and explicit limitations |
| E. Discovery | duplicate/relative links, mixed origins, sitemap errors/size cap, redirect scope, user list, five-page cap | no out-of-scope discovered page loaded |
| F. Manifest and CLI | schema, checksum, failure/partial output, path containment, retries, missing artifact | evidence verifiable and consumable by Phase 2 |
| G. Container | non-root, sandbox active, deny direct egress, resource caps and teardown | fail closed if isolation unavailable |
| H. Benchmarks and regression | all Phase 0 tests, 10 captures per fixture, 100 sequential checks, ten authorized public sites | recorded acceptance results, not estimates |

### Detailed acceptance matrix
- URL unit: localhost, 127.0.0.1, 10.x, 192.168.x, 169.254.169.254, [::1], mapped IPv6, decimal-encoded IP, file/data schemes; extend for CGNAT, IPv6 unique-local/link-local, Unicode/IDNA, invalid ports, embedded credentials, malformed authorities, ambiguous numeric hostnames, DNS errors and mixed answers.
- Network integration: public-equivalent fixture redirects or embeds a private canary; simulated rebinding between validation/dial; navigation, CSS/image, iframe, JS fetch, popup, worker and alternate protocol paths; verify zero private canary connections using independent counters. Negative and positive TLS tests. No requests against real metadata services.
- Browser integration: slow navigation <=30s budget with bounded teardown, hanging page <=90s, infinite scroll and lazy-image behavior; verify tile overlap and truncation for long fixture, no seam gaps across short fixtures, screenshot cap, stable element coordinate mapping and event ordering.
- Stability: capture each of five clean fixture page types ten times per viewport in the pinned container (150 checks), compare corresponding tiles using pixelmatch and report worst/median changed-pixel percentage, all comparisons <0.1% as PRD. Failed or missing captures are not counted as passes. Compare same dimensions and thresholds; no masking differences merely to pass.
- Leak: 100 sequential checks in a long-lived worker process, including successful and timeout paths. Sample RSS and process counts after cleanup, distinguish browser cache warm-up; proposed initial criterion: final 20-check median RSS no more than 10% above first post-warm-up 20-check median, no monotonic growth trend and zero orphan browser processes at end. Record raw time series and justify if threshold changes.
- Real sites: choose ten authorized/appropriate public URLs across static, SPA, docs, storefront and article types. Single-page read-only tests across all three profiles; multi-page discovery only on controlled or verified scope. Record success, errors, blocked resources, capture timing, coverage and artifacts per URL. No bypasses; replace an unsuitable target transparently before benchmark or mark failure, not a silent pass. Report crashes, partial and failed checks separately.
- Manual gate: run CLI from clean clone in isolated worker image, inspect representative evidence and trace diagnostics, verify no internal network access, confirm artifact geometry and truncation. Run pnpm lint, typecheck, test, test:integration, plus Phase 0 regression suites. Do not invoke paid evaluation automatically for doc-only work.

## Gate and deliverables

All PRD Phase 1 gates are mandatory: all SSRF cases blocked, ten real public sites captured without crashes, fixture pixel difference <0.1%; additionally demonstrate required 100-check leak test, bounded capture/cleanup, valid manifest, manual verification, and earlier tests green. Write docs/phases/1-report.md with commands, measured counts, timing, pixel diffs, memory/process series and actual security evidence. No merge/tag or Phase 2 until evidence passes. Plan approval precedes implementation. Choose proxy implementation and exact container networking only after testing baseline compatibility; if deployment platform cannot enforce egress, keep public capture disabled rather than relying on application checks.

## Sources researched (2026-12-08)

- OWASP SSRF Prevention Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html
- Playwright Page API (routing redirect/pop-up limits): https://playwright.dev/docs/api/class-page
- Playwright BrowserContext API (network interception, service workers and WebSockets): https://playwright.dev/docs/api/class-browsercontext
- Playwright BrowserType API (sandbox setting): https://playwright.dev/docs/api/class-browsertype
- Playwright Docker guidance: https://playwright.dev/docs/docker
- Playwright Frame API (networkidle discouraged): https://playwright.dev/docs/api/class-frame
- IANA IPv4 and IPv6 special-purpose registries: https://www.iana.org/assignments/iana-ipv4-special-registry and https://www.iana.org/assignments/iana-ipv6-special-registry

Research sources inform the proposed design, not proof it is secure. All tests and engineering limits above are prospective, not executed or measured.
