# Phase 1 technical research and decision record

2026-12-08 | Draft, documentation only | Companion to 1-plan.md. Source of requirements: docs/PRD.md §§10.1, 19, 21 and Phase 1. No implementation or security claims until Phase 0 gates pass and the owner approves the implementation plan. Phase 0 remediation run 48047975887: deterministic verify succeeded, live remediation in progress at research time. Do not touch phase-0 during the run.

## Decisions and alternatives

| Area | Proposed choice | Alternative / reason |
| --- | --- | --- |
| Browser | Playwright Chromium on a pinned matching container image | Puppeteer adds stack migration; remote browser vendor adds cost and trust assumptions |
| Runtime | Existing Node 22 / TypeScript / pnpm workspace | Avoid Python or Go rewrite; compare performance only if profiling reveals bottleneck |
| URL/IP | WHATWG URL + reviewed ipaddr.js release, IANA deny ranges | Regex alone is not a security boundary; verify library range handling against registries |
| Egress | Separate minimal HTTP forward / HTTPS CONNECT proxy with injected DNS resolver and dialer | Squid or another mature proxy is worth comparing if it can prove address-pinned dialing and policy enforcement; browser route callbacks alone rejected |
| Geometry | Playwright CDP session, DOMSnapshot + accessibility tree, normalized into own schema | Page evaluate is useful for targeted measurements but brittle under page modifications and TS runtime serialization; avoid naive ARIA attribute-only extraction |
| Stability | pngjs + pixelmatch, plus exact decoded RGBA comparison | SSIM can hide small defects; no perceptual-only pass gate |
| Artifacts | Zod versioned manifest, atomic file writes, SHA-256 | No database or external blob service in Phase 1 |
| Test environment | Linux CI plus isolated Docker Compose smoke | Windows Docker Desktop may behave differently; developer workstation is not proof of Linux isolation |

Dependency selections are proposals, not approvals of current release security. Before implementation, inspect pinned versions, advisories, license, transitive dependency changes and browser support. Use matching Playwright package/image versions, pin digest after validation, avoid upgrading Phase 0 mid-experiment.

## ADR-1: mandatory egress isolation

Docker internal bridge is not sufficient alone: Docker documents that the ordinary internal bridge gateway/host can be reachable. Evaluate Docker Engine 28+ isolated bridge gateway mode for both enabled IP families, plus host firewall restrictions. Worker joins only dedicated isolated network; proxy joins worker network and separate outbound network. Proxy listens only on worker-facing interface, no published ports, no default-open services. Deny host gateway, metadata, private and special-purpose IP ranges for IPv4 and IPv6 at firewall, not merely proxy. Host and proxy control services must not share the worker network. DNS is performed only by proxy via designated resolver, with network rules limiting resolver access. Disable arbitrary DNS/UDP/QUIC/WebRTC egress; test direct connections independently of browser proxy settings. If Docker backend lacks required enforcement, fail closed. Do not mount host socket, use host networking, privileged mode, or host IPC. Use bounded private shm and init process. Non-root Chromium sandbox must be verified in the actual image, using compatible seccomp/user namespaces and no broad privileges.

Proxy threat model:
- Accept only absolute HTTP request targets with consistent Host and scheme/port; HTTPS CONNECT accepts strict host:port including bracketed IPv6. Strip hop-by-hop headers and reject protocol ambiguities. Reject unsupported upgrades, malformed requests, excessive headers, bodies and idle tunnels. Node HTTP parser limits are not a substitute for explicit policy.
- Use controlled DNS A/AAAA queries. A valid NODATA for one family is acceptable if the other provides valid addresses; NXDOMAIN/timeouts/SERVFAIL and mixed permitted/blocked answers fail closed. Bound DNS resolution, validate CNAME terminal addresses. Do not use hostnames in subsequent socket dialing; connect to validated numeric IP, preserve TLS SNI and certificate checks in Chromium. Test actual peer IP. Avoid automatic client redirect handling in sitemap fetch; check each target separately.
- HTTPS CONNECT is opaque; cannot promise path inspection, individual encrypted request byte counts, or HTTP redirect visibility from the proxy. Browser-side events supply those details; proxy enforces destination and connection/aggregate byte limits regardless of browser visibility. Browser callbacks are defense-in-depth. No TLS MITM.
- Test through an isolated fixture network with a canary and injectable resolver: no connection to denied endpoint, even under rebind, mixed DNS, redirect, iframe, worker, CSS URL, popup, direct TCP/UDP. Never test on real cloud metadata services.
- Preflight capability check must verify actual firewall and network namespace configuration before allowing public capture. Do not allow a production bypass flag. Explicitly distinguish fixture-only harness from public execution.

Sources: https://docs.docker.com/reference/cli/docker/network/create/ ; https://docs.docker.com/engine/network/port-publishing/ ; https://docs.docker.com/engine/network/firewall-iptables/ ; https://docs.docker.com/compose/how-tos/networking ; https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html ; https://nodejs.org/docs/latest-v22.x/api/net.html ; https://nodejs.org/docs/latest-v22.x/api/dns.html ; https://playwright.dev/docs/docker ; https://playwright.dev/docs/api/class-browsertype .

## ADR-2: geometry aligned with screenshot tiles

Phase 0 demonstrated the risk of clipping false positives, popup false negatives, and TSX browser callback helpers leaking into page.evaluate (e.g. __name). Reuse proven fixture code only after regression tests and preserve the current baseline. Use typed, browser-compatible compiled scripts or helper methods tested through the exact CLI runtime; no implicit transpiler globals. Capture per tile after scroll stabilization, rather than collecting one DOM map and assuming all tiles have identical state.

Prefer Playwright-created CDP sessions to obtain DOMSnapshot.captureSnapshot and Accessibility.getFullAXTree; join on backendDOMNodeId plus frame/target identity where supported. Experimental protocol fields must be contract-tested against pinned Chromium; never publish remote debugging ports. Cross-origin/OOPIF frames may require separate sessions and explicit coordinate transforms; report missing frame coverage instead of claiming complete coverage. Do not collect raw input values or unnecessary DOM attributes. Preserve explicit geometric evidence and redacted visible text, not entire page source. CDP is Chromium-specific by design, so do not imply cross-browser support.

Evidence contract per tile:
- tileId, actual scroll x/y, viewport CSS size, screenshot pixel size, scale, timestamp, document height, coverage bounds, truncation.
- Each element: stable per-capture ID, frame chain, selector candidate, node role/name, visibility, viewport box, document box, scroll/client dimensions, overflow, z-index, position, clipping ancestor references, optional text bounds. Include source/availability for each measurement.
- Record fixed and sticky geometry at each tile. Do not add scroll offset to fixed element coordinates and interpret it as one stable document location; keep occurrence-specific bounds. Use scroll offset plus CSS coordinate transformation for normal-flow elements; for nested frames account for frame origin, scroll and transforms. Record unrepresentable or clipped boxes explicitly.
- CSS scale one screenshot pixel per CSS pixel; DPR=1 initially. Record actual scale. Future crop can intersect a tile's element viewport rectangle and clamp to image bounds; no coordinates inferred from AI. Phase 2 consumes candidate geometry; Phase 1 does not classify defects.

Sources: https://chromedevtools.github.io/devtools-protocol/tot/DOMSnapshot/ ; https://chromedevtools.github.io/devtools-protocol/tot/Accessibility/ ; https://playwright.dev/docs/api/class-page ; https://playwright.dev/docs/api/class-elementhandle .

## ADR-3: capture stabilization and image budget

PRD viewports 1440x900, 820x1180, 390x844 touch. Use fixed browser build/fonts/locale/timezone/UA settings. DOMContentLoaded, bounded fonts and image waits, lazy-load scroll sweep, return to top, fixed settle strategy, disable animations/caret, mask sensitive inputs. Do not wait indefinitely for networkidle. Do not force arbitrary UI state or hide defects to stabilize; log policy-based resource suppression and deadline/truncation. Use an overall monotonic deadline that includes cleanup; if context.close hangs, terminate isolated worker process within a reserved cleanup budget. No browser reuse across tenants. Never pass entire tall page to model; first tile is included in six, not extra. Vertical stride floor(0.9 * viewport height), final actual position clamp to document bottom. Capture at most six distinct offsets; maximum theoretical coverage if no clamp: height + 5*stride = desktop 4950, tablet 6490, mobile 4639 CSS pixels. Record actual scroll movement; if height grows or sticky content shifts, explicitly mark coverage. For horizontal overflow preserve viewport evidence and geometry; do not silently widen the page or imply all overflow was photographed. Enforce PRD 5 MB per image with explicit incomplete status if PNG exceeds it and no approved encoding policy meets size. Use lossless PNG initially. Sensitive input masking should apply consistently before every capture, including debug images; no credentials in trace. Verify screenshot masking includes password fields and private controls; arbitrary page content may still contain personal information, so artifact privacy is mandatory.

Sources: https://playwright.dev/docs/api/class-page ; https://playwright.dev/docs/api/class-frame ; https://playwright.dev/docs/api/class-locator .

## ADR-4: quantitative gate integrity

For each of five clean fixture page types across three profiles, capture ten times (150 checks). Fix comparison parameters before running. Use identical dimensions, exact decoded RGBA changed-pixel count as conservative primary stability measure, and pixelmatch diagnostics with includeAA:true and declared threshold; retain diff artifacts. Do not ignore antialiasing, change thresholds after failures, or exclude missing tiles. Each corresponding comparison must be <0.1% changed pixels; report worst and median. Ten-run benchmark includes timeouts separately; failure is not a pass. Test intentional one-pixel and 0.1%-boundary changes. The six-tile cap and truncation should not be mistaken for full page coverage. Real sites are not expected pixel-identical; stability gate is synthetic fixtures only.
For 100 sequential checks log aggregate worker/browser process-tree RSS, cgroup memory.current/peak/events, per-check memory after cleanup, FD count, processes and latency. Warm-up and final windows predefined; proposed <=10% median growth is a research threshold, not measured evidence. Count orphan descendants after teardown, not merely Chromium main PID. Record peak and failures, verify CPU/memory/PID limits. CI Linux and image digest recorded.
For 10 real-site acceptance checks use authorized public URLs, one page per site unless ownership verification is available; capture all three viewports, no retries silently converting failures to success. Save every attempt and categorize blocked, partial, failed, successful. Do not substitute real data with mock reports.

Source: https://github.com/mapbox/pixelmatch#readme .

## Proposed implementation work packages and evidence

P1-A: exact URL/IP policy + resolver unit cases including 169.254.169.254, mapped IPv6, decimal and ambiguous IPs, port, userinfo, schemes, mixed DNS. P1-B: proxy + hermetic canary + Linux container egress proof. P1-C: browser lifecycle/deadline/reaping + CLI runtime regression. P1-D: bounded capture, tile coordinate contracts, AX/DOM normalization, privacy and network/console status. P1-E: safe discovery (same final approved origin, max five pages including seed, capped XML, no external entities, no arbitrary crawling). P1-F: versioned evidence integrity, failure manifest, reproducibility. P1-G: 150 stability checks, 100 sequential checks, ten public sites, manual review and report.

Critical open questions before coding: exact proxy/library choice and reviewed parsing semantics; Docker firewall backend and IPv6 capability; CDP OOPIF coverage and pinned protocol compatibility; image byte cap policy; authorized benchmark site list; reconciliation with final Phase 0 fallback geometry/metrics. No code, benchmark execution, dependency install, live model invocation, merge or Phase 1 branch in this research task.
