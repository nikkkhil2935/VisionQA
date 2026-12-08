import { expect, it, vi } from "vitest";
import { freshScenarios, freshHtml } from "../../fixtures/fresh.ts";
import { retry, retryable } from "../../evals/retry.ts";
import { parseFallback } from "../../packages/judge/fallback.ts";
import { scenarios } from "../../fixtures/site.ts";

it("uses new grouped cases with sufficient positive support", () => {
  const rows = freshScenarios();
  const old = new Set(scenarios().map((s) => s.id));
  expect(rows.every((s) => !old.has(s.id))).toBe(true);
  expect(new Set(rows.map((s) => s.id)).size).toBe(rows.length);
  for (const split of ["tuning", "heldout"]) {
    for (const bug of [
      "overlap",
      "clipping",
      "broken_layout",
      "blocking_popup",
    ]) {
      expect(
        rows.filter((s) => s.split === split && s.bug === bug).length,
      ).toBeGreaterThanOrEqual(10);
    }
  }
  for (const row of rows) {
    expect(
      rows
        .filter((s) => s.group === row.group)
        .every((s) => s.split === row.split),
    ).toBe(true);
    expect(freshHtml(row)).toBe(freshHtml(row));
  }
});
it("retries transient errors, but not invalid requests", async () => {
  const work = vi
    .fn()
    .mockRejectedValueOnce({ status: 429 })
    .mockResolvedValueOnce("ok");
  const sleep = vi.fn(async () => {});
  expect((await retry(work, sleep, () => 0)).value).toBe("ok");
  expect(work).toHaveBeenCalledTimes(2);
  expect(retryable({ status: 400 })).toBe(false);
  expect(retryable({ name: "APIConnectionError" })).toBe(true);
  const bad = vi.fn().mockRejectedValue({ status: 400 });
  await expect(retry(bad, sleep, () => 0)).rejects.toThrow();
  expect(bad).toHaveBeenCalledTimes(1);
});
it("validates explicit generative decisions, without invented probabilities", () => {
  expect(parseFallback('{"clipping":"yes","blocking_popup":"no"}')).toEqual({
    clipping: 1,
    blocking_popup: 0,
  });
  expect(
    parseFallback('{"clipping":"uncertain","blocking_popup":"yes"}'),
  ).toEqual({ clipping: null, blocking_popup: 1 });
  expect(() => parseFallback('{"clipping":true}')).toThrow();
});
