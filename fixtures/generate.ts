import { chromium, type Page } from "playwright";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { scenarios, renderFixture, viewports, type Scenario } from "./site.ts";

export async function capture(page: Page, height: number) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    window.scrollTo(0, 0);
  });
  const full = await page.screenshot({
    fullPage: true,
    animations: "disabled",
    caret: "hide",
  });
  const docHeight = await page.evaluate(
    () => document.documentElement.scrollHeight,
  );
  const tiles: Buffer[] = [];
  const positions: number[] = [];
  const step = Math.max(1, Math.floor(height * 0.9));
  const bottom = Math.max(0, docHeight - height);
  for (let y = 0; tiles.length < 6; y += step) {
    const actual = Math.min(y, bottom);
    await page.evaluate((y) => window.scrollTo(0, y), actual);
    tiles.push(
      await page.screenshot({ animations: "disabled", caret: "hide" }),
    );
    positions.push(actual);
    if (actual === bottom) break;
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  return {
    full,
    tiles,
    positions,
    truncated: (positions.at(-1) ?? 0) < bottom,
  };
}
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");
export type Entry = Scenario & {
  full: string;
  tiles: string[];
  positions: number[];
  truncated: boolean;
  sha256: string;
  tileSha256: string[];
};
export async function generate(output = "artifacts/fixtures") {
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  try {
    const entries: Entry[] = [];
    for (const s of scenarios()) {
      const v = viewports.find((v) => v.name === s.viewport)!;
      const context = await browser.newContext({
        viewport: { width: v.width, height: v.height },
        deviceScaleFactor: 1,
        locale: "en-US",
        timezoneId: "UTC",
        reducedMotion: "reduce",
        hasTouch: v.name === "mobile",
        serviceWorkers: "block",
      });
      try {
        await context.route("**/*", (r) => r.abort());
        const page = await context.newPage();
        await page.setContent(renderFixture(s));
        const result = await capture(page, v.height);
        const full = s.id + ".png";
        const tiles = result.tiles.map((_, i) => s.id + "-tile-" + i + ".png");
        await writeFile(resolve(output, full), result.full);
        await Promise.all(
          result.tiles.map((b, i) => writeFile(resolve(output, tiles[i]!), b)),
        );
        entries.push({
          ...s,
          full,
          tiles,
          positions: result.positions,
          truncated: result.truncated,
          sha256: sha(result.full),
          tileSha256: result.tiles.map(sha),
        });
      } finally {
        await context.close();
      }
    }
    await writeFile(
      resolve(output, "manifest.json"),
      JSON.stringify(
        { schemaVersion: 1, browserVersion: browser.version(), entries },
        null,
        2,
      ) + "\n",
    );
    console.log(
      JSON.stringify({
        entries: entries.length,
        clean: entries.filter((e) => e.mutation === "clean").length,
        broken: entries.filter((e) => e.mutation !== "clean").length,
        browserVersion: browser.version(),
      }),
    );
  } finally {
    await browser.close();
  }
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  generate(process.argv[2]).catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
}
