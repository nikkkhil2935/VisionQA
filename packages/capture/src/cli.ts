import { chromium } from "playwright";
import { mkdir, readFile, mkdtemp } from "node:fs/promises";
import { resolve } from "node:path";
import { captureFixture } from "./fixture-runner.ts";
import { canonicalUrl } from "./policy.ts";
import { viewports } from "../../../fixtures/site.ts";
async function main() {
  const [mode, path] = process.argv.slice(2);
  if (mode !== "--fixture") {
    if (mode) canonicalUrl(mode);
    throw new Error(
      "Public URL capture is disabled until proxy and network isolation pass security verification. Use --fixture <trusted-local-html>.",
    );
  }
  if (!path)
    throw new Error("Usage: pnpm capture --fixture <trusted-local-html>");
  const html = await readFile(resolve(path), "utf8");
  await mkdir("artifacts/capture", { recursive: true, mode: 0o700 });
  const root = await mkdtemp(resolve("artifacts/capture", "fixture-"));
  const browser = await chromium.launch();
  try {
    for (const profile of viewports) {
      const dir = resolve(root, profile.name);
      await mkdir(dir, { mode: 0o700 });
      const result = await captureFixture(browser, html, dir, profile);
      console.log(
        JSON.stringify({
          profile: profile.name,
          status: result.status,
          tiles: result.tiles.length,
          output: dir,
        }),
      );
    }
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : "Capture failed");
  process.exitCode = 1;
});
