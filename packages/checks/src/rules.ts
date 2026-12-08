import { createHash } from "node:crypto";
import { z } from "zod";

const finite = z.number().finite().nonnegative();
const id = z.string().min(1).max(500);
const evidenceSchema = z.object({
  url: z.string().url(),
  viewport: z.string().min(1),
  width: finite.positive(),
  scrollWidth: finite.optional(),
  elements: z
    .array(
      z.object({
        id,
        visible: z.boolean(),
        hasText: z.boolean(),
        clientWidth: finite,
        clientHeight: finite,
        scrollWidth: finite,
        scrollHeight: finite,
        overflowX: z.string(),
        overflowY: z.string(),
        intentionalTruncation: z.boolean(),
      }),
    )
    .optional(),
  images: z
    .array(
      z.object({
        id,
        visible: z.boolean(),
        complete: z.boolean(),
        hasSource: z.boolean(),
        naturalWidth: finite,
      }),
    )
    .optional(),
  links: z
    .array(
      z.object({
        id,
        url: z.string(),
        status: z.number().int().min(100).max(599),
      }),
    )
    .optional(),
  lcpMs: finite.optional(),
  cls: finite.optional(),
});
export type Evidence = z.input<typeof evidenceSchema>;
export const implemented = [
  "horizontal_overflow",
  "clipped_text",
  "broken_image",
  "broken_internal_link",
  "lcp",
  "cls",
] as const;
type Rule = (typeof implemented)[number];
type Severity = "serious" | "moderate";
export type Finding = {
  rule: Rule;
  severity: Severity;
  source: "measured";
  elementId: string;
  fingerprint: string;
  group: string;
  message: string;
};
const digest = (v: unknown) =>
  createHash("sha256").update(JSON.stringify(v)).digest("hex");
export function evaluate(input: Evidence) {
  const e = evidenceSchema.parse(input),
    url = new URL(e.url);
  if (
    !["https:", "http:"].includes(url.protocol) ||
    url.username ||
    url.password
  )
    throw new Error("Unsupported evidence URL");
  url.hash = "";
  // Preserve query semantics in identity, never expose URL or query in a finding.
  const findings: Finding[] = [];
  const unevaluated: string[] = [
    "covered_control",
    "overlap_candidate",
    "console_errors",
    "failed_requests",
    "small_tap_target",
    "axe_accessibility",
    "overlay_candidate",
  ];
  const add = (
    rule: Rule,
    severity: Severity,
    elementId: string,
    message: string,
  ) => {
    const group = digest([rule, url.href, elementId]);
    findings.push({
      rule,
      severity,
      source: "measured",
      elementId,
      group,
      fingerprint: digest([rule, url.href, e.viewport, elementId]),
      message,
    });
  };
  if (e.scrollWidth === undefined) unevaluated.push("horizontal_overflow");
  else if (e.scrollWidth > e.width)
    add(
      "horizontal_overflow",
      "serious",
      "document",
      "Document scroll width exceeds viewport width.",
    );
  if (e.elements === undefined) unevaluated.push("clipped_text");
  else
    for (const el of e.elements) {
      if (
        !el.visible ||
        !el.hasText ||
        el.intentionalTruncation ||
        !el.clientWidth ||
        !el.clientHeight
      )
        continue;
      const x =
        ["hidden", "clip"].includes(el.overflowX) &&
        el.scrollWidth > el.clientWidth;
      const y =
        ["hidden", "clip"].includes(el.overflowY) &&
        el.scrollHeight > el.clientHeight;
      if (x || y)
        add(
          "clipped_text",
          "moderate",
          el.id,
          "Measured text container exceeds its clipping boundary.",
        );
    }
  if (e.images === undefined) unevaluated.push("broken_image");
  else
    for (const img of e.images)
      if (
        img.visible &&
        img.complete &&
        img.hasSource &&
        img.naturalWidth === 0
      )
        add(
          "broken_image",
          "moderate",
          img.id,
          "Completed image has no natural width.",
        );
  if (e.links === undefined) unevaluated.push("broken_internal_link");
  else
    for (const link of e.links) {
      let target: URL;
      try {
        target = new URL(link.url, url);
      } catch {
        continue;
      }
      if (
        target.origin === url.origin &&
        !target.username &&
        !target.password &&
        link.status >= 400
      )
        add(
          "broken_internal_link",
          "serious",
          link.id,
          "Observed same-origin link returned an HTTP error.",
        );
    }
  if (e.lcpMs === undefined) unevaluated.push("lcp");
  else if (e.lcpMs > 2500)
    add("lcp", "moderate", "document", "Measured lab LCP exceeds 2.5 seconds.");
  if (e.cls === undefined) unevaluated.push("cls");
  else if (e.cls > 0.1)
    add("cls", "moderate", "document", "Measured lab CLS exceeds 0.1.");
  return {
    findings: [
      ...new Map(findings.map((f) => [f.fingerprint, f])).values(),
    ].sort(
      (a, b) =>
        a.rule.localeCompare(b.rule) ||
        a.fingerprint.localeCompare(b.fingerprint),
    ),
    unevaluated: [...new Set(unevaluated)].sort(),
  };
}
