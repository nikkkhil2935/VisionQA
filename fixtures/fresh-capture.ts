import { chromium, type Page } from "playwright";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { freshScenarios, freshHtml, type FreshScenario } from "./fresh.ts";
import { viewports } from "./site.ts";
export const hash = (b: Buffer | string) =>
  createHash("sha256").update(b).digest("hex");
export async function geometry(page: Page) {
  return page.evaluate(() => {
    const helpers = {
      visible(el: Element) {
        const r = el.getBoundingClientRect(),
          s = getComputedStyle(el);
        return (
          r.width > 0 &&
          r.height > 0 &&
          r.bottom > 0 &&
          r.top < innerHeight &&
          r.right > 0 &&
          r.left < innerWidth &&
          s.visibility === "visible" &&
          s.display !== "none"
        );
      },
      rect(el: Element) {
        const r = el.getBoundingClientRect();
        return {
          x: Math.round(r.x),
          y: Math.round(r.y),
          width: Math.round(r.width),
          height: Math.round(r.height),
        };
      },
    };
    const elements = Array.from(document.querySelectorAll("body *")).filter(
      helpers.visible,
    );
    const textContainers = elements
      .filter((el) =>
        Array.from(el.childNodes).some(
          (n) => n.nodeType === 3 && n.textContent?.trim(),
        ),
      )
      .map((el) => {
        const s = getComputedStyle(el);
        return {
          tag: el.tagName,
          text: (el.textContent ?? "").slice(0, 250),
          ...helpers.rect(el),
          clientWidth: el.clientWidth,
          clientHeight: el.clientHeight,
          scrollWidth: el.scrollWidth,
          scrollHeight: el.scrollHeight,
          overflowX: s.overflowX,
          overflowY: s.overflowY,
          textOverflow: s.textOverflow,
        };
      });
    const fixed = elements
      .filter((el) =>
        ["fixed", "sticky"].includes(getComputedStyle(el).position),
      )
      .map((el) => ({
        ...helpers.rect(el),
        text: (el.textContent ?? "").slice(0, 250),
        controls: Array.from(el.querySelectorAll("button,a,[role=button]"))
          .filter(helpers.visible)
          .map((c) => ({
            text: (c.getAttribute("aria-label") ?? c.textContent ?? "").slice(
              0,
              100,
            ),
            ...helpers.rect(c),
          })),
      }));
    const controls = elements
      .filter((el) => el.matches("button,a,input,[role=button]"))
      .map((el) => {
        const r = el.getBoundingClientRect();
        const hit = document.elementFromPoint(
          r.x + r.width / 2,
          r.y + r.height / 2,
        );
        return {
          text: (el.getAttribute("aria-label") ?? el.textContent ?? "").slice(
            0,
            100,
          ),
          ...helpers.rect(el),
          centerCovered: hit !== null && !el.contains(hit),
        };
      });
    return {
      viewport: { width: innerWidth, height: innerHeight },
      textContainers,
      fixed,
      controls,
    };
  });
}
export type FreshEntry = FreshScenario & {
  image: string;
  sha256: string;
  geometry: Awaited<ReturnType<typeof geometry>>;
};
export async function generateFresh(output = "artifacts/fresh") {
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch();
  const entries: FreshEntry[] = [];
  try {
    for (const row of freshScenarios()) {
      const v = viewports.find((v) => v.name === row.viewport)!;
      const ctx = await browser.newContext({
        viewport: { width: v.width, height: v.height },
        deviceScaleFactor: 1,
        locale: "en-US",
        timezoneId: "UTC",
        hasTouch: v.name === "mobile",
        reducedMotion: "reduce",
        serviceWorkers: "block",
      });
      try {
        await ctx.route("**/*", (r) => r.abort());
        const page = await ctx.newPage();
        await page.setContent(freshHtml(row));
        await page.evaluate(() => document.fonts.ready);
        const evidence = await geometry(page);
        const png = await page.screenshot({
          animations: "disabled",
          caret: "hide",
        });
        const image = row.id + ".png";
        await writeFile(resolve(output, image), png);
        entries.push({ ...row, image, sha256: hash(png), geometry: evidence });
      } finally {
        await ctx.close();
      }
    }
    await writeFile(
      resolve(output, "manifest.json"),
      JSON.stringify(
        { version: 2, browser: browser.version(), entries },
        null,
        2,
      ),
    );
    console.log(
      JSON.stringify({
        count: entries.length,
        clean: entries.filter((e) => e.bug === "clean").length,
        browser: browser.version(),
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
  generateFresh(process.argv[2]).catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
}
