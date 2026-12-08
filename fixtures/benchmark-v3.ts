import { bugs, freshScenarios, type FreshScenario } from "./fresh.ts";
export const benchmarkCases = (): FreshScenario[] =>
  freshScenarios().map((c) => ({
    ...c,
    id: c.id.replace(/^v2-/, "v3-"),
    group: c.group.replace(/^v2-/, "v3-"),
  }));

const copy = {
  landing: [
    "Find a better route",
    "Plan your trip",
    "Explore flexible train passes and regional connections for your upcoming journey.",
  ],
  product: [
    "Compact field camera",
    "Add to basket",
    "A weather-resistant camera with manual controls, a rechargeable battery and a protective travel case.",
  ],
  cart: [
    "Check your order",
    "Review delivery",
    "Your selected equipment is ready to ship. Review availability and the delivery address.",
  ],
  checkout: [
    "Where should we deliver?",
    "Confirm delivery",
    "Provide a complete address so that the carrier can deliver your package securely.",
  ],
  article: [
    "Making a small workshop useful",
    "Save article",
    "Choose tools carefully and arrange the workbench to keep your workspace comfortable and safe.",
  ],
} as const;
const regions = ["Harbour", "Summit", "Riverside", "Orchard"];
export function benchmarkHtml(c: FreshScenario) {
  const [title, action, description] = copy[c.page];
  const heldout = c.split === "heldout";
  const region = regions[bugs.indexOf(c.pairedBug)]!;
  const brand =
    (heldout ? "Aster" : "Cobalt") +
    " " +
    region +
    (c.variant ? " Studio" : " Works");
  const color = c.variant ? "#763b28" : "#154b76";
  const isClip = c.bug === "clipping";
  const isOverlap = c.bug === "overlap";
  const isBroken = c.bug === "broken_layout";
  const ellipsis = c.bug === "clean" && c.pairedBug === "clipping";
  const dismiss = c.bug === "clean" && c.pairedBug === "blocking_popup";
  const popup = c.bug === "blocking_popup" || dismiss;
  const styles = `
    *{box-sizing:border-box}html{font-family:${heldout ? "Georgia,serif" : "Arial,sans-serif"};color:#202b36;background:#edf1f5}body{margin:0}
    header{padding:18px clamp(12px,5vw,60px);background:${color};color:white;display:flex;align-items:center;justify-content:space-between;gap:16px}
    nav{display:flex;gap:12px}main{width:min(100%,1060px);margin:auto;padding:24px;display:${heldout ? "flex" : "grid"};grid-template-columns:1.2fr 1fr;gap:24px;align-items:flex-start}
    .content{flex:1.2;min-width:0;background:white;position:relative;padding:24px;border-radius:12px;border:1px solid #c9d4df}
    aside{flex:1;min-width:0;background:#f9fbfd;border:1px solid #c9d4df;padding:18px;border-radius:12px}
    h1{font-size:clamp(26px,4vw,42px);margin:0 0 18px;line-height:1.15}p{font-size:17px;line-height:25px;margin:0 0 18px}
    button{padding:12px 16px;border:0;border-radius:6px;background:${color};color:white;font-size:16px;cursor:pointer}
    input{display:block;width:100%;padding:10px;margin:7px 0 14px;border:1px solid #9aa8b6}
    .illustration{height:120px;background:repeating-linear-gradient(125deg,#d8e8e8 0 22px,#9bbfc3 22px 44px);border-radius:8px}
    .note{font-size:14px;color:#465462}
    .trim{overflow:hidden;${c.variant ? "height:31px;max-width:172px" : "height:16px;max-width:235px"}}
    .trim-line{overflow:hidden;white-space:nowrap;max-width:170px;text-overflow:ellipsis}
    .conflict{position:absolute;top:25px;left:15px;right:15px;z-index:3;background:#f6d283;color:#34200a;padding:17px;font:bold 21px Arial}
    .veil{position:fixed;inset:0;background:#15232de8;z-index:12;display:flex;align-items:center;justify-content:center}
    .dialog{padding:24px;width:min(88vw,450px);background:white;border-radius:8px;color:#202b36}
    .dialog button+button{margin-left:8px}
    @media(max-width:680px){main{display:block;padding:12px}.content{padding:16px}aside{margin-top:12px}header{padding:14px}nav{gap:6px}}
  `;
  const lead =
    '<p class="' +
    (isClip && !c.variant ? "trim" : ellipsis ? "trim-line" : "") +
    '">' +
    description +
    "</p>";
  const text =
    isClip && c.variant ? '<div class="trim">' + lead + "</div>" : lead;
  const main =
    '<main><section class="content"><h1>' +
    title +
    "</h1>" +
    (isOverlap
      ? '<div class="conflict">Reserved for members today</div>'
      : "") +
    text +
    (c.page === "checkout" ? "<label>Street address<input></label>" : "") +
    '<button type="button">' +
    action +
    '</button><p class="note">Service information for ' +
    brand +
    ".</p></section>" +
    '<aside><div class="illustration" aria-hidden="true"></div><h2>' +
    (heldout ? "Additional information" : "Good to know") +
    "</h2><p>Compare your options before you make a decision.</p></aside></main>";
  const header = heldout
    ? "<header><nav>Discover · Help</nav><strong>" +
      brand +
      "</strong></header>"
    : "<header><strong>" +
      brand +
      "</strong><nav>Explore · Contact</nav></header>";
  const modal = popup
    ? '<div class="veil"><section class="dialog" role="dialog" aria-modal="true"><h2>' +
      (heldout ? "Access your account" : "Join our community") +
      "</h2><p>Sign in to continue using this service.</p><button>Sign in</button>" +
      (dismiss ? '<button aria-label="Dismiss dialog">Not now</button>' : "") +
      "</section></div>"
    : "";
  return (
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' +
    title +
    "</title>" +
    (isBroken ? "" : "<style>" + styles + "</style>") +
    "</head><body>" +
    header +
    main +
    modal +
    "</body></html>"
  );
}
