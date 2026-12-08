import { expect, it } from "vitest";
import { chromium } from "playwright";
import { measure } from "../../fixtures/benchmark-capture.ts";
import { benchmarkCases, benchmarkHtml } from "../../fixtures/benchmark-v3.ts";
import { viewports } from "../../fixtures/site.ts";

it("distinguishes clipped ancestors, intentional ellipsis, unrelated overlap and modal layering", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 820, height: 1180 },
    });
    try {
      await page.setContent(
        '<p style="width:120px;height:12px;overflow:hidden;font:20px Arial">A long important sentence with multiple lines</p>',
      );
      expect((await measure(page)).clips.length).toBeGreaterThan(0);
      await page.setContent(
        '<div style="width:120px;height:12px;overflow:hidden"><p style="margin:0;font:20px Arial">A long important sentence with multiple lines</p></div>',
      );
      expect((await measure(page)).clips.length).toBeGreaterThan(0);
      await page.setContent(
        '<p style="width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">A deliberately shortened long title</p>',
      );
      const ellipsis = await measure(page);
      expect(ellipsis.clips).toHaveLength(0);
      expect(ellipsis.intentional.length).toBeGreaterThan(0);
      await page.setContent(
        '<div style="position:relative"><p style="font:24px Arial;margin:0">Important content</p><div style="position:absolute;inset:0;background:orange">Cover</div></div>',
      );
      expect((await measure(page)).overlaps.length).toBeGreaterThan(0);
      await page.setContent(
        '<p>Important content</p><div role="dialog" style="position:fixed;inset:0;background:white"><button>Close</button></div>',
      );
      expect((await measure(page)).overlaps).toHaveLength(0);
      for (const split of ["tuning", "heldout"]) {
        for (const bug of ["clipping", "overlap"]) {
          const row = benchmarkCases().find(
            (c) => c.split === split && c.bug === bug && c.variant === 1,
          )!;
          const v = viewports.find((x) => x.name === row.viewport)!;
          await page.setViewportSize({ width: v.width, height: v.height });
          await page.setContent(benchmarkHtml(row));
          const e = await measure(page);
          expect(
            bug === "clipping" ? e.clips.length : e.overlaps.length,
          ).toBeGreaterThan(0);
        }
      }
    } finally {
      await page.close();
    }
  } finally {
    await browser.close();
  }
}, 60000);
