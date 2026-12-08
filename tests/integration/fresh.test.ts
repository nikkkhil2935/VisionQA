import { expect, it } from "vitest";
import { chromium } from "playwright";
import { freshScenarios, freshHtml } from "../../fixtures/fresh.ts";
import { geometry } from "../../fixtures/fresh-capture.ts";
import { viewports } from "../../fixtures/site.ts";
it("captures paired clipping and popup evidence without label leakage", async () => {
  const browser = await chromium.launch();
  try {
    for (const split of ["tuning", "heldout"]) {
      for (const bug of ["clipping", "blocking_popup"]) {
        const positive = freshScenarios().find(
          (s) => s.split === split && s.bug === bug,
        )!;
        const negative = freshScenarios().find(
          (s) => s.group === positive.group && s.bug === "clean",
        )!;
        const v = viewports.find((v) => v.name === positive.viewport)!;
        const page = await browser.newPage({
          viewport: { width: v.width, height: v.height },
        });
        try {
          await page.setContent(freshHtml(positive));
          const a = await geometry(page);
          const image = await page.screenshot({ animations: "disabled" });
          expect(await page.screenshot({ animations: "disabled" })).toEqual(
            image,
          );
          await page.setContent(freshHtml(negative));
          const b = await geometry(page);
          expect(await page.screenshot({ animations: "disabled" })).not.toEqual(
            image,
          );
          if (bug === "clipping") {
            expect(
              a.textContainers.some(
                (e) =>
                  e.scrollHeight > e.clientHeight && e.overflowY === "hidden",
              ),
            ).toBe(true);
            expect(
              b.textContainers.some((e) => e.textOverflow === "ellipsis"),
            ).toBe(true);
          } else {
            expect(
              a.fixed.some((e) =>
                e.controls.every((c) => c.text !== "Close dialog"),
              ),
            ).toBe(true);
            expect(
              b.fixed.some((e) =>
                e.controls.some((c) => c.text === "Close dialog"),
              ),
            ).toBe(true);
          }
        } finally {
          await page.close();
        }
      }
    }
  } finally {
    await browser.close();
  }
}, 60000);
