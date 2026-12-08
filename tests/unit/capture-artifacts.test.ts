import { expect, it } from "vitest";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  artifact,
  tileOffsets,
  redactUrl,
} from "../../packages/capture/src/artifacts.ts";
it("limits tiles to six and reports covered height", () => {
  expect(tileOffsets(300, 900)).toEqual({ offsets: [0], truncated: false });
  expect(tileOffsets(1700, 900)).toEqual({
    offsets: [0, 800],
    truncated: false,
  });
  expect(tileOffsets(8000, 900)).toEqual({
    offsets: [0, 810, 1620, 2430, 3240, 4050],
    truncated: true,
  });
});
it("redacts query values and fragments", () => {
  expect(redactUrl("https://example.com/?secret=123#token")).toBe(
    "https://example.com/?secret=REDACTED",
  );
  expect(redactUrl("https://user:pass@example.com/")).toBe("[redacted]");
});
it("writes artifacts with checksums and rejects unsafe paths", async () => {
  const root = await mkdtemp(join(tmpdir(), "visionqa-"));
  try {
    const a = await artifact(root, "tile.png", Buffer.from("abc"));
    expect(a).toMatchObject({
      path: "tile.png",
      bytes: 3,
      sha256:
        "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    });
    expect(await readFile(join(root, "tile.png"), "utf8")).toBe("abc");
    await expect(
      artifact(root, "../outside", Buffer.from("x")),
    ).rejects.toThrow();
    await expect(
      artifact(root, "tile.png", Buffer.from("overwrite")),
    ).rejects.toThrow();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
