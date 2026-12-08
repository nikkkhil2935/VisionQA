import { expect, it, vi } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkpoint, type JudgeResult } from "../../evals/checkpoint.ts";
import { retry } from "../../evals/retry.ts";

it("reuses successful exact inputs, retries failed inputs and invalidates changed inputs", async () => {
  const dir = await mkdtemp(join(tmpdir(), "visionqa-"));
  const result = {
    probabilities: { clipping: 1 },
    input: 10,
    output: 2,
    cost: 0.01,
  };
  const run = vi
    .fn<() => Promise<JudgeResult>>()
    .mockRejectedValueOnce({ status: 400 })
    .mockResolvedValue(result);
  const execute = (work: () => Promise<JudgeResult>) =>
    retry(
      work,
      async () => {},
      () => 0,
    );
  try {
    const failed = await checkpoint(dir, { image: "a" }, run, execute);
    expect(failed.value).toBeNull();
    const recovered = await checkpoint(dir, { image: "a" }, run, execute);
    expect(recovered.value).toEqual(result);
    expect(recovered.attempts).toHaveLength(2);
    expect(await checkpoint(dir, { image: "a" }, run, execute)).toEqual(
      recovered,
    );
    expect(run).toHaveBeenCalledTimes(2);
    await checkpoint(dir, { image: "b" }, run, execute);
    expect(run).toHaveBeenCalledTimes(3);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
