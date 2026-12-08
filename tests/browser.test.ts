import { chromium } from "playwright";
import { expect, it } from "vitest";
import {
  scenarios,
  renderFixture,
  mutations,
  viewports,
} from "../fixtures/site.ts";

it("renders clean and all seven mutations reproducibly", async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    for (const mutation of ["clean", ...mutations]) {
      const row = scenarios().find(
        (r) =>
          r.mutation === mutation &&
          (mutation !== "mobile_overflow" || r.viewport === "mobile"),
      )!;
      const v = viewports.find((v) => v.name === row.viewport)!;
      const page = await browser.newPage({
        viewport: { width: v.width, height: v.height },
        deviceScaleFactor: 1,
      });
      try {
        const capture = async () => {
          await page.setContent(renderFixture(row));
          await page.evaluate(() => document.fonts.ready);
          return page.screenshot({ animations: "disabled", fullPage: true });
        };
        expect(await capture()).toEqual(await capture());
        if (mutation === "mobile_overflow")
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
          ).toBeGreaterThan(390);
        if (mutation === "blocking_popup")
          expect(await page.locator(".blocking").isVisible()).toBe(true);
        if (mutation === "broken_layout")
          expect(await page.locator("style").count()).toBe(0);
        if (mutation === "placeholder_text")
          expect(await page.getByText(/Lorem ipsum/).isVisible()).toBe(true);
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
}, 60000);
