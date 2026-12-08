import { describe, expect, it } from "vitest";
import {
  scenarios,
  mutations,
  renderFixture,
  viewports,
} from "../../fixtures/site.ts";

describe("fixture dataset", () => {
  it("has five page types, seven defects, three profiles and at least half clean", () => {
    const all = scenarios();
    expect(new Set(all.map((s) => s.page)).size).toBe(5);
    expect(mutations).toHaveLength(7);
    expect(viewports).toHaveLength(3);
    expect(all.length).toBeGreaterThanOrEqual(60);
    expect(
      all.filter((s) => s.mutation === "clean").length,
    ).toBeGreaterThanOrEqual(all.length / 2);
    expect(new Set(all.map((s) => s.id)).size).toBe(all.length);
  });
  it("keeps each scenario group in one split and supplies both classes", () => {
    const all = scenarios();
    for (const row of all) {
      expect(
        all
          .filter((s) => s.group === row.group)
          .every((s) => s.split === row.split),
      ).toBe(true);
    }
    for (const split of ["tuning", "heldout"]) {
      for (const defect of mutations.slice(0, 4)) {
        expect(
          all.some((s) => s.split === split && s.mutation === defect),
        ).toBe(true);
      }
    }
  });
  it("renders deterministically and every mutation changes the HTML", () => {
    const all = scenarios();
    for (const s of all) {
      expect(renderFixture(s)).toBe(renderFixture(s));
      if (s.mutation !== "clean")
        expect(renderFixture(s)).not.toBe(
          renderFixture({ ...s, mutation: "clean" }),
        );
    }
  });
});
