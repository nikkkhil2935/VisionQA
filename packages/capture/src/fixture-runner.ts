import type { Browser } from "playwright";
import {
  artifact,
  maxImageBytes,
  redactUrl,
  tileOffsets,
} from "./artifacts.ts";
import { policyVersion } from "./policy.ts";
import { z } from "zod";
const artifactSchema = z.object({
  path: z.string(),
  bytes: z.number().int().nonnegative(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
});
const tileSchema = artifactSchema.extend({
  x: z.number(),
  y: z.number(),
  width: z.number().positive(),
  height: z.number().positive(),
});
const manifestSchema = z.object({
  version: z.literal(1),
  mode: z.literal("offline_fixture"),
  status: z.enum(["success", "partial"]),
  policyVersion: z.string(),
  browser: z.string(),
  viewport: z.object({
    width: z.number(),
    height: z.number(),
    name: z.string(),
  }),
  elapsedMs: z.number(),
  tiles: z.array(tileSchema).min(1).max(6),
  truncated: z.boolean(),
  artifacts: z.array(artifactSchema),
  limitations: z.array(z.string()),
});
type Profile = { width: number; height: number; name: string };
export async function captureFixture(
  browser: Browser,
  html: string,
  root: string,
  viewport: Profile,
) {
  if (html.length > 500_000) throw new Error("Fixture size cap exceeded");
  const start = performance.now();
  const ctx = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    deviceScaleFactor: 1,
    locale: "en-US",
    timezoneId: "UTC",
    hasTouch: viewport.name === "mobile",
    reducedMotion: "reduce",
    acceptDownloads: false,
    javaScriptEnabled: false,
    serviceWorkers: "block",
    userAgent: "VisionQA fixture capture/0.1",
  });
  const network: {
    url: string;
    method: string;
    type: string;
    reason: string;
  }[] = [];
  const consoleLevels: string[] = [];
  let eventsTruncated = false;
  try {
    // Offline fixtures only: deny all network, including all popup/subresource traffic.
    await ctx.route("**/*", async (route) => {
      const request = route.request();
      if (network.length < 1000)
        network.push({
          url: redactUrl(request.url()),
          method: request.method(),
          type: request.resourceType(),
          reason: "offline_fixture_policy",
        });
      else eventsTruncated = true;
      await route.abort();
    });
    await ctx.routeWebSocket("**/*", (ws) => ws.close());
    const page = await ctx.newPage();
    page.setDefaultTimeout(5000);
    page.on("popup", (p) => {
      void p.close().catch(() => {});
    });
    page.on("console", (m) => {
      if (consoleLevels.length < 1000) consoleLevels.push(m.type());
      else eventsTruncated = true;
    });
    page.on("pageerror", () => {
      if (consoleLevels.length < 1000) consoleLevels.push("pageerror");
      else eventsTruncated = true;
    });
    // No arbitrary script in the fixture runner. This function is not a public URL capture API.
    await page.setContent(html, {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });
    await page.evaluate(() =>
      Promise.race([
        document.fonts.ready,
        new Promise((r) => setTimeout(r, 2000)),
      ]),
    );
    const height = await page.evaluate(
      () => document.documentElement.scrollHeight,
    );
    const planned = tileOffsets(height, viewport.height);
    for (const y of planned.offsets)
      await page.evaluate((y) => window.scrollTo(0, y), y);
    await page.evaluate(() => window.scrollTo(0, 0));
    const tiles = [];
    const elementMaps = [];
    const limitations = [
      "offline_only",
      "accessible_name_approximation",
      "frame_geometry_not_collected",
      "console_messages_omitted_for_privacy",
    ];
    for (const y of planned.offsets) {
      if (performance.now() - start > 85000)
        throw new Error("Capture deadline exceeded");
      await page.evaluate((y) => window.scrollTo(0, y), y);
      const actual = await page.evaluate(() => ({
        x: window.scrollX,
        y: window.scrollY,
      }));
      const elements = await page.evaluate(() => {
        const all = Array.from(document.querySelectorAll("body *"));
        const rows = [];
        for (const el of all.slice(0, 5000)) {
          const r = el.getBoundingClientRect(),
            s = getComputedStyle(el);
          if (
            r.width <= 0 ||
            r.height <= 0 ||
            r.bottom <= 0 ||
            r.top >= innerHeight ||
            r.right <= 0 ||
            r.left >= innerWidth ||
            s.visibility !== "visible" ||
            s.display === "none"
          )
            continue;
          const directText = Array.from(el.childNodes)
            .filter((n) => n.nodeType === 3)
            .map((n) => n.textContent ?? "")
            .join(" ")
            .trim();
          if (
            !directText &&
            !el.matches("button,input,select,textarea,a,[role]")
          )
            continue;
          const tag = el.tagName.toLowerCase();
          const path = [];
          for (
            let node: Element | null = el;
            node && node !== document.body;
            node = node.parentElement
          ) {
            path.unshift(
              node.tagName.toLowerCase() +
                ":nth-child(" +
                (Array.from(node.parentElement?.children ?? []).indexOf(node) +
                  1) +
                ")",
            );
          }
          rows.push({
            selector: "body > " + path.join(" > "),
            tag,
            role: el.getAttribute("role") ?? tag,
            name: el.matches("input,textarea,select,[contenteditable]")
              ? ""
              : (el.getAttribute("aria-label") ?? directText).slice(0, 250),
            box: { x: r.x, y: r.y, width: r.width, height: r.height },
            documentBox: {
              x: r.x + scrollX,
              y: r.y + scrollY,
              width: r.width,
              height: r.height,
            },
            overflowX: s.overflowX,
            overflowY: s.overflowY,
            zIndex: s.zIndex,
            position: s.position,
            clientWidth: el.clientWidth,
            clientHeight: el.clientHeight,
            scrollWidth: el.scrollWidth,
            scrollHeight: el.scrollHeight,
          });
        }
        return {
          rows,
          truncated: all.length > 5000,
          frames: document.querySelectorAll("iframe,frame").length,
        };
      });
      if (elements.truncated) limitations.push("element_limit");
      if (elements.frames) limitations.push("frames_omitted");
      elementMaps.push({ offset: actual, ...elements });
      const png = await page.screenshot({
        animations: "disabled",
        caret: "hide",
        mask: [page.locator("input,textarea,select,[contenteditable]")],
        timeout: 5000,
      });
      if (png.length > maxImageBytes)
        throw new Error("Image size cap exceeded");
      tiles.push({
        ...(await artifact(root, "tile-" + tiles.length + ".png", png)),
        ...actual,
        width: viewport.width,
        height: viewport.height,
      });
    }
    const finalHeight = await page.evaluate(
      () => document.documentElement.scrollHeight,
    );
    const truncated =
      planned.truncated || tiles.at(-1)!.y + viewport.height < finalHeight;
    if (eventsTruncated) limitations.push("event_limit");
    const artifacts = await Promise.all([
      artifact(
        root,
        "elements.json",
        Buffer.from(JSON.stringify(elementMaps, null, 2)),
      ),
      artifact(
        root,
        "network.json",
        Buffer.from(JSON.stringify(network, null, 2)),
      ),
      artifact(
        root,
        "console.json",
        Buffer.from(JSON.stringify(consoleLevels, null, 2)),
      ),
    ]);
    const manifest = manifestSchema.parse({
      version: 1,
      mode: "offline_fixture",
      status:
        truncated ||
        eventsTruncated ||
        network.length ||
        limitations.includes("element_limit") ||
        limitations.includes("frames_omitted")
          ? "partial"
          : "success",
      policyVersion,
      browser: browser.version(),
      viewport,
      elapsedMs: performance.now() - start,
      tiles,
      truncated,
      artifacts,
      limitations: [...new Set(limitations)],
    });
    await artifact(
      root,
      "manifest.json",
      Buffer.from(JSON.stringify(manifest, null, 2)),
    );
    return manifest;
  } finally {
    await ctx.close();
  }
}
