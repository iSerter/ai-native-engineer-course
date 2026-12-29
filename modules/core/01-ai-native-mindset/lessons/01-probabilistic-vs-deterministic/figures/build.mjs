#!/usr/bin/env node
/** Draws this lesson's figures. Run: node figures/build.mjs */
import fs from "node:fs";
import path from "node:path";

const OUT = import.meta.dirname;
const C = {
  ink: "#1D1D1F", text: "#55555B", muted: "#6E6E73", line: "#C7C7CE", panel: "#F5F5F7",
  blue: "#009CE0", blueInk: "#0077AB", blueSoft: "#EEF8FD",
  violet: "#8B5CF6", violetInk: "#6D3FD1", violetSoft: "#F5F1FE",
  amber: "#F08C00", amberInk: "#A05000", amberSoft: "#FFF6E8",
  red: "#E5484D", redInk: "#C02A3C", redSoft: "#FFF1F2",
};
const SANS = "Inter, system-ui, -apple-system, 'Segoe UI', sans-serif";
const MONO = "'JetBrains Mono', ui-monospace, Menlo, monospace";

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const text = (x, y, s, { size = 24, fill = C.text, weight = 400, anchor = "start", mono = false } = {}) =>
  `<text x="${x}" y="${y}" font-family="${mono ? MONO : SANS}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" xml:space="preserve">${esc(s)}</text>`;
const box = (x, y, w, h, { r = 20, fill = "#fff", stroke = C.line, width = 3, dash = false } = {}) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"${dash ? ' stroke-dasharray="12 10" stroke-linecap="round"' : ""}/>`;
const arrow = (x1, y1, x2, y2, color = C.ink) => {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const p = (d) => `${(x2 - 13 * Math.cos(a - d)).toFixed(1)} ${(y2 - 13 * Math.sin(a - d)).toFixed(1)}`;
  return `<path d="M${x1} ${y1}L${x2} ${y2}M${p(0.7)}L${x2} ${y2}L${p(-0.7)}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
};
const save = (name, w, h, title, body) =>
  fs.writeFileSync(
    path.join(OUT, name),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${title}">\n<rect width="${w}" height="${h}" rx="24" fill="#fff"/>\n${body.flat(9).join("\n")}\n</svg>\n`
  );

// The same spread is used in the figure, the deck and the video. Runs 1 to 3 are no, no, yes.
const YES = new Set([2, 7, 12, 15, 21, 28, 30, 34, 41, 46, 49, 53, 58, 60, 67, 71, 76, 83, 85, 92, 97]);

save("run-it-again.svg", 1200, 560, "One refund ticket sent a hundred times to the same prompt: most replies refuse, some approve", [
  box(40, 150, 330, 250, { fill: C.panel, stroke: "none" }),
  text(72, 200, "Order #1042", { size: 26, weight: 600, fill: C.ink }),
  text(72, 244, "Delivered 47 days ago"),
  text(72, 280, "Policy: 30 days"),
  text(72, 340, "Same ticket, same prompt,", { size: 22, fill: C.muted }),
  text(72, 370, "sent 100 times", { size: 22, fill: C.muted }),
  arrow(392, 275, 462, 275),
  Array.from({ length: 100 }, (_, i) => {
    const [x, y] = [492 + (i % 20) * 34, 130 + Math.floor(i / 20) * 58];
    return YES.has(i)
      ? `<rect x="${x}" y="${y}" width="26" height="46" rx="7" fill="${C.red}"/>`
      : `<rect x="${x + 1.5}" y="${y + 1.5}" width="23" height="43" rx="6" fill="#fff" stroke="${C.line}" stroke-width="3"/>`;
  }),
  `<rect x="493.5" y="446" width="20" height="26" rx="5" fill="#fff" stroke="${C.line}" stroke-width="3"/>`,
  text(526, 468, "Refuse (follows the policy)", { size: 22 }),
  `<rect x="838" y="445" width="22" height="28" rx="6" fill="${C.red}"/>`,
  text(872, 468, "Approve (breaks it)", { size: 22, fill: C.redInk, weight: 500 }),
  text(492, 92, "100 replies to one ticket", { size: 26, weight: 600, fill: C.ink }),
  text(1166, 92, "Illustrative", { size: 22, fill: C.muted, anchor: "end" }),
]);

const rules = [
  ["the customer owns the order", "customer_id = :user_id"],
  ["delivered in the last 30 days", "delivered_at >= NOW() - INTERVAL '30 days'"],
  ["the total is under $200", "amount_cents < 20000"],
];
save("rules-to-code.svg", 1200, 560, "Three rules move from the prompt into SQL; one question stays with the model", [
  text(40, 66, "In the prompt", { size: 26, weight: 600, fill: C.violetInk }),
  text(540, 66, "In code", { size: 26, weight: 600, fill: C.blueInk }),
  rules.map(([rule, sql], i) => {
    const y = 96 + i * 100;
    return [
      box(40, y, 390, 72, { fill: C.panel, stroke: "none", r: 16 }),
      text(66, y + 45, rule, { fill: C.muted }),
      arrow(446, y + 36, 522, y + 36),
      box(540, y, 620, 72, { fill: C.blueSoft, stroke: C.blue, r: 16 }),
      text(564, y + 44, sql, { mono: true, size: 21, fill: C.ink }),
    ];
  }),
  box(41.5, 416, 1117, 104, { fill: C.violetSoft, stroke: C.violet, r: 52, dash: true }),
  text(92, 477, "Why is this customer writing?", { size: 28, weight: 600, fill: C.ink }),
  text(1108, 477, "Stays with the model", { size: 24, weight: 500, fill: C.violetInk, anchor: "end" }),
]);

const stages = [
  { x: 40, title: "Check the order", sub: ["Owner, 30 days,", "under $200"], stroke: C.blue, ink: C.blueInk, fill: "#fff", tag: "Code", exit: "Outside policy" },
  { x: 340, title: "Read message", sub: ["Reason, plus", "exact words"], stroke: C.violet, ink: C.violetInk, fill: C.violetSoft, tag: "Model", dash: true },
  { x: 640, title: "Check the quote", sub: ["Valid shape, words", "really there"], stroke: C.blue, ink: C.blueInk, fill: "#fff", tag: "Code", exit: "No match" },
  { x: 940, title: "Issue refund", sub: ["Amount comes from", "the database"], stroke: C.amber, ink: C.amberInk, fill: C.amberSoft, tag: "Action" },
];
save("pipeline.svg", 1200, 500, "Code checks the order, the model reads the message, code checks the quote, then the refund is issued", [
  stages.map((s, i) => [
    box(s.x, 50, 220, 220, { stroke: s.stroke, fill: s.fill, dash: s.dash, r: s.dash ? 56 : 20 }),
    text(s.x + 28, 100, s.tag, { size: 21, weight: 600, fill: s.ink }),
    text(s.x + 28, 162, s.title, { size: 21, weight: 600, fill: C.ink }),
    s.sub.map((line, n) => text(s.x + 28, 198 + n * 28, line, { size: 19 })),
    i < 3 ? arrow(s.x + 234, 160, s.x + 286, 160) : "",
    s.exit
      ? [arrow(s.x + 110, 284, s.x + 110, 372, C.red), text(s.x + 128, 334, s.exit, { size: 20, fill: C.redInk, weight: 500 })]
      : "",
  ]),
  box(40, 386, 820, 72, { fill: C.redSoft, stroke: C.red, r: 18 }),
  text(68, 430, "A person takes a look", { size: 23, weight: 600, fill: C.redInk }),
]);
console.log("✓ 3 figures");
