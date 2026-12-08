import { pages, viewports } from "./site.ts";

export const bugs = [
  "overlap",
  "clipping",
  "broken_layout",
  "blocking_popup",
] as const;
export type FreshScenario = {
  id: string;
  group: string;
  page: (typeof pages)[number];
  split: "tuning" | "heldout";
  viewport: (typeof viewports)[number]["name"];
  variant: number;
  bug: (typeof bugs)[number] | "clean";
  pairedBug: (typeof bugs)[number];
};
export function freshScenarios(): FreshScenario[] {
  return pages.flatMap((page, p) =>
    (["tuning", "heldout"] as const).flatMap((split, s) =>
      bugs.flatMap((pairedBug, b) =>
        [0, 1].flatMap((variant) => {
          const group = ["v2", page, split, pairedBug, variant].join("-");
          const viewport = viewports[(p + b + variant + s) % 3]!.name;
          return (["clean", pairedBug] as const).map((bug) => ({
            id: group + "-" + bug,
            group,
            page,
            split,
            viewport,
            variant,
            bug,
            pairedBug,
          }));
        }),
      ),
    ),
  );
}
const content = {
  landing: [
    "Plan the next great day",
    "Reserve a space",
    "Choose a room with plenty of light and a flexible layout.",
  ],
  product: [
    "Studio ceramic lamp",
    "Add to bag",
    "Hand-finished ceramic base with a linen shade and warm light.",
  ],
  cart: [
    "Review your basket",
    "Continue to checkout",
    "Your items are reserved while you review delivery.",
  ],
  checkout: [
    "Shipping information",
    "Review order",
    "Confirm the complete delivery address before proceeding.",
  ],
  article: [
    "A guide to balcony gardens",
    "Read more",
    "Select plants suited to the amount of sunshine on your balcony.",
  ],
} as const;
export function freshHtml(s: FreshScenario) {
  const [title, action, lead] = content[s.page];
  const heldout = s.split === "heldout";
  const dark = (s.variant + Number(heldout)) % 2 === 0;
  const clipped = s.bug === "clipping";
  const overlay = s.bug === "blocking_popup";
  const ellipsis = s.bug === "clean" && s.pairedBug === "clipping";
  const dismissible = s.bug === "clean" && s.pairedBug === "blocking_popup";
  const styles = `
    *{box-sizing:border-box}body{margin:0;font:16px Arial,sans-serif;background:${dark ? "#17232d" : "#f4f3ec"};color:${dark ? "#f5f9fc" : "#26292b"}}
    header{padding:18px 24px;display:flex;justify-content:space-between;border-bottom:1px solid currentColor;gap:12px}
    main{max-width:1000px;margin:auto;padding:24px;display:grid;grid-template-columns:${heldout ? "1fr 1.3fr" : "1.4fr 1fr"};gap:18px}
    section,aside{position:relative;min-width:0;border:1px solid #82919b;padding:20px;border-radius:${heldout ? 2 : 14}px}
    h1{font-size:clamp(25px,4vw,44px);margin:0 0 14px;line-height:1.15}p{line-height:24px;margin:0 0 16px}
    button{background:#c5e8a5;color:#192b12;padding:11px 16px;border:1px solid #78935c;border-radius:4px;font-size:16px}
    input{display:block;max-width:100%;width:100%;padding:8px;margin:6px 0 12px}
    .graphic{height:112px;background:linear-gradient(125deg,#9c765a,#d8c4a2);border-radius:8px}
    .clip{overflow:hidden;${heldout ? "width:140px;height:31px" : "height:18px;width:190px"}}
    .ellipsis{max-width:160px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .collision{position:absolute;z-index:5;top:${heldout ? 30 : 42}px;left:8px;right:8px;background:#ffd194;color:#341d12;padding:14px;font-size:20px}
    .shade{position:fixed;inset:0;background:#18212de8;display:grid;place-items:center;z-index:20}
    .notice{width:min(86vw,420px);background:#fff;color:#222;padding:24px;border-radius:8px}
    @media(max-width:680px){main{display:block;padding:12px}section,aside{padding:14px}aside{margin-top:12px}}
  `;
  const form =
    s.page === "checkout"
      ? '<label>Delivery address<input value=""></label>'
      : "";
  return (
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
    title +
    "</title>" +
    (s.bug === "broken_layout" ? "" : "<style>" + styles + "</style>") +
    "<body><header><strong>" +
    (heldout ? "Common Ground" : "Daymark") +
    "</strong><span>Help · Explore</span></header><main><section><h1>" +
    title +
    "</h1>" +
    (s.bug === "overlap"
      ? '<div class="collision">Limited availability today</div>'
      : "") +
    '<p class="' +
    (clipped ? "clip" : ellipsis ? "ellipsis" : "") +
    '">' +
    lead +
    "</p>" +
    form +
    '<button type="button">' +
    action +
    '</button></section><aside><div class="graphic"></div><h2>' +
    (heldout ? "Useful details" : "What to expect") +
    "</h2><p>Carefully prepared information for your next step.</p></aside></main>" +
    (overlay || dismissible
      ? '<div class="shade"><div class="notice"><h2>' +
        (heldout ? "Member access" : "Stay informed") +
        "</h2><p>Sign up to continue.</p><button>Join now</button>" +
        (dismissible
          ? '<button aria-label="Close dialog">Close</button>'
          : "") +
        "</div></div>"
      : "") +
    "</body></html>"
  );
}
