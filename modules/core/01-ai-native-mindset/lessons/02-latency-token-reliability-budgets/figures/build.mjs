#!/usr/bin/env node
/** Draws this lesson's figures. Run: node figures/build.mjs */
import { C, arrow, box, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const line = (x1, y1, x2, y2, color, width = 3, dash = "") =>
  `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="${color}" stroke-width="${width}" stroke-linecap="round"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`;

// 0.95 to the power of 1…5, for a hundred tickets
const right = [1, 2, 3, 4, 5].map((n) => Math.round(100 * 0.95 ** n));
save("five-calls.svg", 1200, 470, "A hundred tickets through five model calls: 95, 90, 86, 81, then 77 are still right", [
  text(40, 66, "100 tickets, five model calls in a row", { size: 26, weight: 600, fill: C.ink }),
  text(1160, 66, "Each call is right 95% of the time", { size: 22, fill: C.muted, anchor: "end" }),
  right.map((n, i) => {
    const x = 40 + i * 232;
    const h = 2.2 * n;
    return [
      box(x + 1.5, 112, 190, 220, { r: 24, fill: "#F9D3D6", stroke: "none" }),
      box(x + 1.5, 112 + 220 - h, 190, h, { r: 24, fill: C.violetSoft, stroke: C.violet, dash: true }),
      text(x + 96, 250, String(n), { size: 64, weight: 650, fill: C.ink, anchor: "middle" }),
      text(x + 96, 376, `Call ${i + 1}`, { size: 24, weight: 500, fill: C.violetInk, anchor: "middle" }),
      i < 4 ? arrow(x + 200, 222, x + 224, 222) : "",
    ];
  }),
  text(40, 434, "Tickets still right after each call. The other 23 went wrong somewhere, and each call looked fine on its own.", { size: 21 }),
]);

const PX = 1100 / 3130; // px per ms
const X0 = 40;
const at = (ms) => X0 + ms * PX;
const bar = (y, from, ms, style) => box(at(from) + 1.5, y, ms * PX - 3, 62, { r: 10, ...style });
const code = { fill: C.blueSoft, stroke: C.blue };
const model = { fill: C.violetSoft, stroke: C.violet, dash: true, r: 22 };
const trip = { fill: C.panel, stroke: C.line };
const pay = { fill: C.amberSoft, stroke: C.amber };

function row(y, title, total, tokens, tries) {
  const call = 350 + (tokens / 80) * 1000;
  const parts = [bar(y, 0, 100, trip), bar(y, 100, 25, { fill: C.blue, stroke: C.blue, r: 3 })];
  let t = 125;
  for (let i = 0; i < tries; i++) {
    parts.push(bar(y, t, call, model));
    parts.push(text(at(t + call / 2), y + 39, `${i ? "Again" : "Model"}, ${call.toLocaleString("en-US")} ms`, { size: 21, weight: 500, fill: C.violetInk, anchor: "middle" }));
    t += call + 2;
  }
  parts.push(bar(y, t, 180, pay), bar(y, t + 180, 100, trip));
  t += 280;
  if (t !== total) throw new Error(`${title}: ${t}`);
  const late = t > 2500;
  return [
    text(X0, y - 20, title, { size: 24, weight: 600, fill: C.ink }),
    parts,
    text(at(t) + (late ? 0 : 16), late ? y - 20 : y + 40, `${total.toLocaleString("en-US")} ms`, { size: 24, weight: 650, fill: late ? C.redInk : C.ink, anchor: late ? "end" : "start" }),
  ];
}

save("deadline.svg", 1200, 560, "A retry with the long reply passes the 2,500 ms deadline; with the short reply it fits", [
  line(at(2500), 60, at(2500), 470, C.red, 4),
  text(at(2500) - 14, 74, "Deadline, 2,500 ms", { size: 22, weight: 600, fill: C.redInk, anchor: "end" }),
  row(118, "80-token reply, one try", 1757, 80, 1),
  row(258, "80-token reply, two tries", 3109, 80, 2),
  row(398, "20-token reply, two tries", 1609, 20, 2),
  [["Network", C.panel, C.line, false], ["Load the order", C.blue, C.blue, false], ["Model call", C.violetSoft, C.violet, true], ["Pay and save", C.amberSoft, C.amber, false]].map(([label, fill, stroke, dash], i) => [
    dash
      ? `<rect x="${X0 + 1.5 + i * 215}" y="502" width="26" height="26" rx="9" fill="${fill}" stroke="${stroke}" stroke-width="3" stroke-dasharray="7 5"/>`
      : box(X0 + 1.5 + i * 215, 502, 26, 26, { r: 7, fill, stroke }),
    text(X0 + 40 + i * 215, 523, label, { size: 21 }),
  ]),
  text(1160, 523, "Illustrative timings", { size: 21, fill: C.muted, anchor: "end" }),
]);
console.log("✓ 2 figures");
