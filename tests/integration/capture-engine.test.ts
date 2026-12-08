import { expect, it } from "vitest";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { captureFixture } from "../../packages/capture/src/fixture-runner.ts";
it("captures bounded offline tiles and records blocked network without leaking inputs", async () => {
  const dir = await mkdtemp(join(tmpdir(), "visionqa-capture-"));
  const browser = await chromium.launch();
  try {
    const result = await captureFixture(
      browser,
      '<main><h1>Fixture</h1><input value="secret123"><img src="http://127.0.0.1/x"><div style="height:8000px">Long content</div></main>',
      dir,
      { width: 390, height: 844, name: "mobile" },
    );
    expect(result.tiles).toHaveLength(6);
    expect(result.truncated).toBe(true);
    expect(result.status).toBe("partial");
    const elements = await readFile(join(dir, "elements.json"), "utf8");
    expect(elements).toContain("Fixture");
    expect(elements).not.toContain("secret123");
    const network = await readFile(join(dir, "network.json"), "utf8");
    expect(network).toContain("offline_fixture_policy");
    expect(await readFile(join(dir, "manifest.json"), "utf8")).toContain(
      "sha256",
    );
    expect(browser.contexts()).toHaveLength(0);
  } finally {
    await browser.close();
    await rm(dir, { recursive: true, force: true });
  }
}, 60000);
