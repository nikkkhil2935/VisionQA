import { expect, it } from "vitest";
import {
  parseDecision,
  paidEquivalentCost,
} from "../../packages/judge/decisions.ts";

it("uses probability of yes, not confidence", () => {
  expect(
    parseDecision(
      {
        answers: { overlap: { type: "noul", noul: 0.03, confidence: 0.97 } },
        usage: { total_input_tokens: 100, total_output_tokens: 0 },
      },
      ["overlap"],
    ),
  ).toEqual({ probabilities: { overlap: 0.03 }, tokens: 100 });
});
it("rejects missing and malformed responses", () => {
  expect(() =>
    parseDecision(
      {
        answers: {},
        usage: { total_input_tokens: 100, total_output_tokens: 0 },
      },
      ["overlap"],
    ),
  ).toThrow();
  expect(() =>
    parseDecision(
      {
        answers: { overlap: { type: "noul", noul: 1.4, confidence: 0.9 } },
        usage: { total_input_tokens: 100, total_output_tokens: 0 },
      },
      ["overlap"],
    ),
  ).toThrow();
});
it("computes paid-equivalent cost, not the actual invoice", () =>
  expect(paidEquivalentCost(1000000)).toBe(0.1));
