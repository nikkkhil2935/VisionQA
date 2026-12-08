import { describe, expect, it } from "vitest";
import {
  scenarios,
  renderFixture,
  mutations,
  viewports,
} from "../fixtures/site.ts";
import { metrics, chooseThreshold } from "../evals/metrics.ts";
import {
  parseDecision,
  questionKeys,
  questions,
} from "../packages/judge/decisions.ts";

describe("fixture contracts", () => {
  it("has at least 60 unique examples with half clean and grouped splits", () => {
    const rows = scenarios();
    expect(rows.length).toBeGreaterThanOrEqual(60);
    expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length);
    expect(
      rows.filter((r) => r.mutation === "clean").length,
    ).toBeGreaterThanOrEqual(rows.length / 2);
    for (const row of rows) {
      const group = rows.filter((r) => r.group === row.group);
      expect(new Set(group.map((r) => r.split)).size).toBe(1);
      expect(renderFixture(row)).toBe(renderFixture(row));
    }
    expect(new Set(rows.map((r) => r.page)).size).toBe(5);
    expect(viewports).toHaveLength(3);
    for (const bug of mutations)
      expect(rows.some((r) => r.mutation === bug)).toBe(true);
  });
});
describe("metrics", () => {
  it("counts confusion matrix and missing answers separately", () => {
    expect(
      metrics(
        [
          { truth: true, probability: 0.9 },
          { truth: false, probability: 0.8 },
          { truth: true, probability: 0.1 },
          { truth: false, probability: 0.2 },
          { truth: true, probability: null },
        ],
        0.5,
      ),
    ).toMatchObject({
      tp: 1,
      fp: 1,
      fn: 2,
      tn: 1,
      missing: 1,
      precision: 0.5,
      recall: 1 / 3,
    });
  });
  it("refuses unsupported thresholds", () => {
    expect(chooseThreshold([{ truth: false, probability: 0.1 }])).toBeNull();
  });
});
describe("Decisions contract", () => {
  it("uses probability of yes, not confidence, and rejects missing usage", () => {
    const answers = Object.fromEntries(
      Object.keys(questions("a")).map((k) => [
        k,
        { type: "noul", noul: 0.01, confidence: 0.99 },
      ]),
    );
    const usage = { total_input_tokens: 100, total_output_tokens: 0 };
    expect(
      parseDecision({ answers, usage }, questionKeys).probabilities.overlap,
    ).toBe(0.01);
    expect(() => parseDecision({ answers }, questionKeys)).toThrow();
    const missing = { answers: {}, usage };
    expect(() => parseDecision(missing, questionKeys)).toThrow();
  });
});
