import { expect, it } from "vitest";
import { evaluate, type Evidence } from "../../packages/checks/src/rules.ts";
const base: Evidence = {
  url: "https://example.com/shop",
  viewport: "mobile",
  width: 390,
};
it("flags horizontal overflow only when measured beyond the viewport", () => {
  expect(
    evaluate({ ...base, scrollWidth: 391 }).findings.map((f) => f.rule),
  ).toEqual(["horizontal_overflow"]);
  expect(evaluate({ ...base, scrollWidth: 390 }).findings).toEqual([]);
  expect(evaluate(base).unevaluated).toContain("horizontal_overflow");
});
it("separates clipping from ellipsis, scrollable and offscreen text", () => {
  const element = {
    id: "main/p",
    visible: true,
    clientWidth: 100,
    scrollWidth: 160,
    clientHeight: 30,
    scrollHeight: 30,
    overflowX: "hidden",
    overflowY: "visible",
    intentionalTruncation: false,
    hasText: true,
  } as const;
  expect(
    evaluate({ ...base, elements: [element] }).findings.map((f) => f.rule),
  ).toEqual(["clipped_text"]);
  for (const changed of [
    { intentionalTruncation: true },
    { visible: false },
    { overflowX: "auto" },
  ]) {
    expect(
      evaluate({ ...base, elements: [{ ...element, ...changed }] }).findings,
    ).toEqual([]);
  }
});
it("does not confuse unloaded lazy images with failed images", () => {
  expect(
    evaluate({
      ...base,
      images: [
        {
          id: "hero",
          visible: true,
          complete: true,
          hasSource: true,
          naturalWidth: 0,
        },
      ],
    }).findings[0]?.rule,
  ).toBe("broken_image");
  expect(
    evaluate({
      ...base,
      images: [
        {
          id: "hero",
          visible: true,
          complete: false,
          hasSource: true,
          naturalWidth: 0,
        },
      ],
    }).findings,
  ).toEqual([]);
});
it("checks only observed internal link HTTP errors", () => {
  expect(
    evaluate({
      ...base,
      links: [
        { id: "nav/help", url: "https://example.com/help", status: 404 },
        { id: "other", url: "https://external.example/help", status: 500 },
      ],
    }).findings.map((f) => f.rule),
  ).toEqual(["broken_internal_link"]);
});
it("does not call missing performance metrics a pass; boundary values are allowed", () => {
  expect(evaluate(base).unevaluated).toContain("lcp");
  expect(evaluate({ ...base, lcpMs: 2500, cls: 0.1 }).findings).toEqual([]);
  expect(
    evaluate({ ...base, lcpMs: 2501, cls: 0.101 })
      .findings.map((f) => f.rule)
      .sort(),
  ).toEqual(["cls", "lcp"]);
});
it("keeps deterministic fingerprints across repeated runs, distinct across viewports", () => {
  const a = evaluate({ ...base, scrollWidth: 450 }).findings[0]!;
  const b = evaluate({ ...base, scrollWidth: 500 }).findings[0]!;
  const c = evaluate({ ...base, viewport: "tablet", scrollWidth: 450 })
    .findings[0]!;
  expect(a.fingerprint).toBe(b.fingerprint);
  expect(a.fingerprint).not.toBe(c.fingerprint);
  expect(a.group).toBe(c.group);
});
