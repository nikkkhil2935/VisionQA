import { describe, expect, it } from "vitest";
import { metrics, chooseThreshold } from "../../evals/metrics.ts";

describe("feasibility metrics", () => {
  const samples = [
    { truth: true, probability: 0.9 },
    { truth: true, probability: 0.7 },
    { truth: false, probability: 0.8 },
    { truth: false, probability: 0.1 },
    { truth: true, probability: null },
  ];
  it("counts missing positives as missed and never passes an incomplete run", () => {
    expect(metrics(samples, 0.75)).toMatchObject({
      tp: 1,
      fp: 1,
      fn: 2,
      tn: 1,
      missing: 1,
      precision: 0.5,
      recall: 1 / 3,
      pass: false,
    });
  });
  it("does not pass zero positives or empty data", () => {
    expect(metrics([], 0.5).pass).toBe(false);
    expect(metrics([{ truth: false, probability: 0.1 }], 0.5).pass).toBe(false);
  });
  it("selects threshold using only supplied tuning samples", () => {
    expect(
      chooseThreshold([
        { truth: true, probability: 0.8 },
        { truth: false, probability: 0.2 },
      ])?.pass,
    ).toBe(true);
  });
});
