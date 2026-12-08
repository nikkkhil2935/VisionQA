import { chromium, type Page } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { benchmarkCases, benchmarkHtml } from "./benchmark-v3.ts";
import { viewports } from "./site.ts";
import { geometry, hash } from "./fresh-capture.ts";

export async function measure(page: Page) {
  const base = await geometry(page);
  const detail = await page.evaluate(() => {
    const helper = {
      box(r: DOMRect) {
        return { x: r.x, y: r.y, width: r.width, height: r.height };
      },
      shown(el: Element) {
        const s = getComputedStyle(el);
        return (
          s.visibility === "visible" &&
          s.display !== "none" &&
          Number(s.opacity) !== 0
        );
      },
      modal(el: Element) {
        for (let node: Element | null = el; node; node = node.parentElement) {
          const s = getComputedStyle(node),
            r = node.getBoundingClientRect();
          if (node.matches('[role="dialog"],dialog,[aria-modal="true"]'))
            return true;
          if (
            s.position === "fixed" &&
            r.width * r.height >= innerWidth * innerHeight * 0.65
          )
            return true;
        }
        return false;
      },
    };
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
    );
    const clips: {
      text: string;
      rect: ReturnType<typeof helper.box>;
      boundary: ReturnType<typeof helper.box>;
    }[] = [];
    const overlaps: {
      text: string;
      rect: ReturnType<typeof helper.box>;
      covering: string;
    }[] = [];
    const intentional: string[] = [];
    let visited = 0;
    let complete = document.querySelector("iframe,frame,canvas") === null;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const el = node.parentElement,
        text = node.textContent?.trim();
      if (
        !el ||
        !text ||
        el.matches("script,style,noscript") ||
        !helper.shown(el)
      )
        continue;
      if (++visited > 1000) {
        complete = false;
        break;
      }
      const range = document.createRange();
      range.selectNodeContents(node);
      const rects = Array.from(range.getClientRects()).filter(
        (r) => r.width > 0 && r.height > 0,
      );
      const ancestors: { r: DOMRect; x: boolean; y: boolean }[] = [];
      let shortened = false,
        transformed = false,
        hidden = false;
      for (
        let a: Element | null = el;
        a && a !== document.body;
        a = a.parentElement
      ) {
        const s = getComputedStyle(a);
        if (!helper.shown(a)) hidden = true;
        if (s.transform !== "none" || s.clipPath !== "none") transformed = true;
        if (
          s.textOverflow === "ellipsis" ||
          (s.webkitLineClamp !== "none" && s.webkitLineClamp !== "")
        )
          shortened = true;
        const x = ["hidden", "clip", "scroll", "auto"].includes(s.overflowX);
        const y = ["hidden", "clip", "scroll", "auto"].includes(s.overflowY);
        if (x || y) {
          const r = a.getBoundingClientRect();
          ancestors.push({
            r: new DOMRect(
              r.x + a.clientLeft,
              r.y + a.clientTop,
              a.clientWidth,
              a.clientHeight,
            ),
            x,
            y,
          });
        }
      }
      if (hidden) continue;
      if (transformed) complete = false;
      if (shortened) intentional.push(text.slice(0, 120));
      for (const r of rects) {
        if (
          r.right <= 0 ||
          r.left >= innerWidth ||
          r.bottom <= 0 ||
          r.top >= innerHeight
        )
          continue;
        const boundary = ancestors.find(
          (a) =>
            (a.x && (r.left < a.r.left - 2 || r.right > a.r.right + 2)) ||
            (a.y && (r.top < a.r.top - 2 || r.bottom > a.r.bottom + 2)),
        );
        if (boundary && !shortened)
          clips.push({
            text: text.slice(0, 120),
            rect: helper.box(r),
            boundary: helper.box(boundary.r),
          });
        if (boundary || shortened || helper.modal(el)) continue;
        for (const fraction of [0.2, 0.5, 0.8]) {
          const x = r.left + r.width * fraction,
            y = r.top + r.height / 2;
          if (x < 0 || x >= innerWidth || y < 0 || y >= innerHeight) continue;
          const hit = document.elementFromPoint(x, y);
          if (
            hit &&
            !el.contains(hit) &&
            !hit.contains(el) &&
            !helper.modal(hit) &&
            helper.shown(hit)
          ) {
            overlaps.push({
              text: text.slice(0, 120),
              rect: helper.box(r),
              covering: (hit.textContent ?? "").trim().slice(0, 100),
            });
            break;
          }
        }
      }
    }
    if (clips.length > 12 || overlaps.length > 12) complete = false;
    const layout = Array.from(
      document.querySelectorAll(
        "body,header,nav,main,section,aside,button,input,h1",
      ),
    )
      .slice(0, 24)
      .map((el) => {
        const s = getComputedStyle(el);
        return {
          tag: el.tagName,
          rect: helper.box(el.getBoundingClientRect()),
          display: s.display,
          font: s.fontFamily,
          fontSize: s.fontSize,
          background: s.backgroundColor,
          padding: s.padding,
          gap: s.gap,
          border: s.borderTopWidth,
        };
      });
    return {
      complete,
      clips: clips.slice(0, 12),
      overlaps: overlaps.slice(0, 12),
      intentional: intentional.slice(0, 12),
      layout,
    };
  });
  return { ...base, ...detail };
}
export async function captureBenchmark(output = "artifacts/benchmark-v3") {
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch();
  const entries = [];
  try {
    for (const c of benchmarkCases()) {
      const v = viewports.find((x) => x.name === c.viewport)!;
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
        await page.setContent(benchmarkHtml(c));
        await page.evaluate(() => document.fonts.ready);
        const evidence = await measure(page);
        const png = await page.screenshot({
          animations: "disabled",
          caret: "hide",
        });
        const image = c.id + ".png";
        await writeFile(resolve(output, image), png);
        const crops = [];
        for (const candidate of [evidence.clips[0], evidence.overlaps[0]]) {
          if (!candidate) continue;
          const r = candidate.rect;
          const x = Math.max(0, Math.floor(r.x - 50)),
            y = Math.max(0, Math.floor(r.y - 50));
          const width = Math.min(
            v.width - x,
            Math.ceil(r.x + r.width + 50) - x,
          );
          const height = Math.min(
            v.height - y,
            Math.ceil(r.y + r.height + 50) - y,
          );
          if (width < 1 || height < 1) continue;
          const bounds = { x, y, width, height };
          const crop = await page.screenshot({
            clip: bounds,
            animations: "disabled",
            caret: "hide",
          });
          const path: string = c.id + "-crop-" + crops.length + ".png";
          await writeFile(resolve(output, path), crop);
          crops.push({ path, sha256: hash(crop), bounds });
        }
        entries.push({ ...c, image, sha256: hash(png), evidence, crops });
      } finally {
        await ctx.close();
      }
    }
    await writeFile(
      resolve(output, "manifest.json"),
      JSON.stringify(
        { version: 3, browser: browser.version(), entries },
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
  captureBenchmark(process.argv[2]).catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
}
