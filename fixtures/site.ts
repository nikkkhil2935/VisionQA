export const viewports = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "tablet", width: 820, height: 1180 },
  { name: "mobile", width: 390, height: 844 },
] as const;
export const pages = [
  "landing",
  "product",
  "cart",
  "checkout",
  "article",
] as const;
export const mutations = [
  "overlap",
  "clipping",
  "broken_layout",
  "blocking_popup",
  "low_contrast",
  "mobile_overflow",
  "placeholder_text",
] as const;
export type Mutation = (typeof mutations)[number] | "clean";
export type Scenario = {
  id: string;
  group: string;
  page: (typeof pages)[number];
  seed: number;
  viewport: (typeof viewports)[number]["name"];
  mutation: Mutation;
  split: "tuning" | "heldout";
};

export function scenarios(): Scenario[] {
  return pages.flatMap((page, p) =>
    Array.from({ length: 3 }, (_, seed) =>
      viewports.flatMap((v, i) => {
        const group = page + "-" + seed;
        const split: Scenario["split"] =
          (p + seed) % 2 === 0 ? "tuning" : "heldout";
        const candidates = mutations.filter((m) => m !== "mobile_overflow");
        const mutation =
          i === 2 && (p + seed) % 3 === 0
            ? "mobile_overflow"
            : candidates[(p * 3 + seed + i) % candidates.length]!;
        return (["clean", mutation] as const).map((m) => ({
          id: group + "-" + v.name + "-" + m,
          group,
          page,
          seed,
          viewport: v.name,
          mutation: m,
          split,
        }));
      }),
    ).flat(),
  );
}
const baseCss = `
*{box-sizing:border-box}html{font-family:Arial,sans-serif;color:#182c2f;background:#f7f9f8}body{margin:0}
header{background:#fff;border-bottom:1px solid #d4e2dc;padding:18px max(20px,calc((100% - 1080px)/2));display:flex;gap:20px;align-items:center;justify-content:space-between;flex-wrap:wrap}
nav{display:flex;gap:16px;flex-wrap:wrap}a{color:#18594f}main{max-width:1080px;margin:0 auto;padding:24px}
.hero{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:24px;align-items:start}
.panel{padding:24px;border:1px solid #d6e3dc;background:white;border-radius:12px;min-width:0}
h1{font-size:clamp(27px,4vw,48px);line-height:1.1;margin:0 0 16px}h2{font-size:22px}
p{line-height:1.65;margin:0 0 16px}button{background:#155e51;color:#fff;border:none;padding:14px 20px;border-radius:8px;font-size:16px;cursor:pointer}
label{display:block;margin:14px 0}input{display:block;width:100%;padding:12px;border:1px solid #9bb0a7;border-radius:6px}
.art{height:200px;background:#dcebe2;border-radius:10px;display:grid;place-items:center;font-size:42px;color:#246b59}
section.details{margin-top:32px}.details article{padding:24px 0;border-top:1px solid #d4e2dc}footer{padding:24px;border-top:1px solid #d4e2dc}
@media(max-width:650px){.hero{grid-template-columns:1fr}main{padding:16px}.panel{padding:18px}}
`;
const css: Partial<Record<Mutation, string>> = {
  overlap:
    ".primary{position:relative}.collision{position:absolute;top:38px;left:15px;right:15px;background:#fef3c7;color:#6f3300;font-size:24px;font-weight:bold;padding:14px;z-index:4}",
  clipping:
    ".lead{height:26px;overflow:hidden;line-height:23px;max-width:200px}",
  blocking_popup:
    ".blocking{position:fixed;inset:0;z-index:100;background:#172a2ee8;display:grid;place-items:center}.blocking .panel{width:min(90vw,500px);text-align:center}",
  low_contrast: ".lead{color:#dce5e0}",
  mobile_overflow: ".primary{min-width:750px}",
};
const copy = {
  landing: [
    "Make room for better work",
    "A workspace built around clear priorities and thoughtful collaboration.",
    "Get started",
  ],
  product: [
    "Everyday canvas backpack",
    "Lightweight, water-resistant storage with adjustable straps and a padded laptop pocket.",
    "Add to cart",
  ],
  cart: [
    "Your shopping bag",
    "Review your items and delivery options before continuing to checkout.",
    "Continue to checkout",
  ],
  checkout: [
    "Delivery details",
    "Enter a delivery address to review shipping and continue to payment.",
    "Continue to payment",
  ],
  article: [
    "A practical guide to small spaces",
    "Simple ways to create a calmer, more useful home with less clutter.",
    "Read the guide",
  ],
} as const;
const variants = ["Fieldwork", "Northline", "Juniper"];
export function renderFixture(s: Scenario): string {
  const [title, lead, action] = copy[s.page];
  const form =
    s.page === "checkout"
      ? '<form><label>Full name<input autocomplete="name"></label><label>Email<input type="email" autocomplete="email"></label><label>Street address<input autocomplete="street-address"></label></form>'
      : "";
  const aside =
    s.page === "cart" || s.page === "checkout"
      ? "<h2>Order summary</h2><p>Canvas backpack × 1</p><p>Subtotal: $48.00</p><p>Delivery calculated at checkout.</p>"
      : '<div class="art" aria-label="Decorative illustration">◆</div><h2>Made for everyday use</h2><p>Considered details, simple materials and reliable support.</p>';
  const mutationStyle = css[s.mutation] ?? "";
  const collision =
    s.mutation === "overlap"
      ? '<div class="collision">Special offer covers the heading</div>'
      : "";
  const overlay =
    s.mutation === "blocking_popup"
      ? '<div class="blocking"><div class="panel"><h2>Subscribe to continue</h2><p>Sign up to unlock this page.</p><button>Subscribe</button></div></div>'
      : "";
  const text =
    s.mutation === "placeholder_text"
      ? "Lorem ipsum dolor sit amet. TODO replace this copy."
      : lead;
  const sections = Array.from(
    { length: 18 },
    (_, i) =>
      "<article><h2>" +
      [
        "Details",
        "Helpful information",
        "How it works",
        "Frequently asked questions",
      ][i % 4] +
      " " +
      (i + 1) +
      "</h2><p>" +
      lead +
      " " +
      variants[s.seed] +
      " is designed to be useful on every screen.</p><p>Explore our recommendations, compare your options and make an informed decision. Contact our team for additional information.</p></article>",
  ).join("");
  return (
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' +
    title +
    "</title>" +
    (s.mutation === "broken_layout"
      ? ""
      : "<style>" + baseCss + mutationStyle + "</style>") +
    "</head><body><header><strong>" +
    variants[s.seed] +
    '</strong><nav aria-label="Main"><a href="#details">Explore</a><a href="#details">Support</a></nav></header><main><div class="hero"><div class="panel primary"><h1>' +
    title +
    "</h1>" +
    collision +
    '<p class="lead">' +
    text +
    "</p>" +
    form +
    '<button type="button">' +
    action +
    '</button></div><aside class="panel">' +
    aside +
    '</aside></div><section class="details" id="details">' +
    sections +
    "</section></main><footer>© 2026 " +
    variants[s.seed] +
    "</footer>" +
    overlay +
    "</body></html>"
  );
}
