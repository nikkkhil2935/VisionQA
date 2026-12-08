import { expect, it } from "vitest";
import { chromium } from "playwright";
import { createHash } from "node:crypto";
import {
  renderFixture,
  scenarios,
  viewports,
  mutations,
} from "../../fixtures/site.ts";
import { capture } from "../../fixtures/generate.ts";

it("reproduces every image and each mutation changes its clean counterpart", async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const hash = (b: Buffer) => createHash("sha256").update(b).digest("hex");
    const all = scenarios();
    for (const s of all) {
      const profile = viewports.find((v) => v.name === s.viewport)!;
      const context = await browser.newContext({
        viewport: { width: profile.width, height: profile.height },
        deviceScaleFactor: 1,
        locale: "en-US",
        timezoneId: "UTC",
        reducedMotion: "reduce",
        hasTouch: profile.name === "mobile",
      });
      try {
        const page = await context.newPage();
        await page.setContent(renderFixture(s));
        const a = await capture(page, profile.height);
        const b = await capture(page, profile.height);
        expect(hash(a.full)).toBe(hash(b.full));
        expect(a.tiles.map(hash)).toEqual(b.tiles.map(hash));
        expect(a.tiles.length).toBeGreaterThan(1);
        if (s.mutation !== "clean") {
          await page.setContent(renderFixture({ ...s, mutation: "clean" }));
          expect(hash((await capture(page, profile.height)).full)).not.toBe(
            hash(a.full),
          );
        }
      } finally {
        await context.close();
      }
    }
    expect(mutations).toHaveLength(7);
  } finally {
    await browser.close();
  }
}, 240000);
