import { expect, it } from "vitest";
import { hybridVerdicts, parseHybrid } from "../../packages/judge/hybrid.ts";
import { freshScenarios } from "../../fixtures/fresh.ts";
import { benchmarkCases, benchmarkHtml } from "../../fixtures/benchmark-v3.ts";

it("uses distinct fresh grouped examples with ten positives per category and split", () => {
  const cases = benchmarkCases();
  const prior = new Set(freshScenarios().map((c) => c.id));
  expect(cases).toHaveLength(160);
  expect(new Set(cases.map((c) => c.id)).size).toBe(cases.length);
  expect(cases.every((c) => !prior.has(c.id))).toBe(true);
  expect(new Set(cases.map(benchmarkHtml)).size).toBe(cases.length);
  for (const split of ["tuning", "heldout"]) {
    for (const bug of [
      "clipping",
      "overlap",
      "broken_layout",
      "blocking_popup",
    ]) {
      expect(
        cases.filter((c) => c.split === split && c.bug === bug),
      ).toHaveLength(10);
    }
  }
  for (const c of cases) {
    expect(
      cases
        .filter((x) => x.group === c.group)
        .every((x) => x.split === c.split),
    ).toBe(true);
  }
});
it("requires explicit measured support for overlap and clipping on complete synthetic evidence", () => {
  const yes = parseHybrid(
    '{"overlap":"yes","clipping":"yes","broken_layout":"no","blocking_popup":"no"}',
  );
  expect(
    hybridVerdicts(yes, { complete: true, overlaps: [], clips: [] }),
  ).toEqual({
    overlap: 0,
    clipping: 0,
    broken_layout: 0,
    blocking_popup: 0,
  });
  expect(
    hybridVerdicts(yes, { complete: true, overlaps: [{}], clips: [{}] }),
  ).toEqual(yes);
  expect(
    hybridVerdicts(yes, { complete: false, overlaps: [], clips: [] }),
  ).toEqual(yes);
  expect(() => parseHybrid('{"overlap":"yes"}')).toThrow();
  const uncertain = parseHybrid(
    '{"overlap":"uncertain","clipping":"no","broken_layout":"no","blocking_popup":"yes"}',
  );
  expect(
    hybridVerdicts(uncertain, { complete: true, overlaps: [], clips: [] })
      .overlap,
  ).toBeNull();
});
