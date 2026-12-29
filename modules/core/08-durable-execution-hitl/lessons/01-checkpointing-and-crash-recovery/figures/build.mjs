#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { C, arrow, box, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const step = (x, w, label, look, dash = false) => [
  box(x, 250, w, 100, { r: dash ? 50 : 18, ...look, dash }),
  text(x + w / 2, 309, label, { size: 25, weight: 600, fill: C.ink, anchor: "middle" }),
];
const code = { stroke: C.blue, fill: C.blueSoft }, model = { stroke: C.violet, fill: C.violetSoft }, outside = { stroke: C.amber, fill: C.amberSoft };

save("where-it-dies.svg", 1200, 480, "Ten customers. At the seventh, the job writes a mail, saves it, sends it with a key, and dies before it saves that the mail is sent.", [
  Array.from({ length: 10 }, (_, i) => {
    const look = i < 6 ? code : i === 6 ? { stroke: C.red, fill: C.redSoft } : { stroke: C.line, fill: C.panel };
    return [box(30 + i * 115, 40, 100, 80, { r: 16, ...look }), text(80 + i * 115, 90, String(i + 1), { size: 30, weight: 700, fill: C.ink, anchor: "middle" })];
  }),
  `<path d="M720 134L30 226M820 134L1170 226" fill="none" stroke="${C.line}" stroke-width="3" stroke-linecap="round"/>`,
  step(30, 200, "Write", model, true), arrow(240, 300, 288, 300),
  step(300, 220, "Save the mail", code), arrow(530, 300, 578, 300),
  step(590, 220, "Send with a key", outside), arrow(820, 300, 938, 300, C.red),
  step(950, 220, "Save “sent”", code),
  `<path d="M890 244L866 296H894L870 352" fill="none" stroke="${C.red}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`,
  text(880, 400, "The job dies here", { size: 25, weight: 600, fill: C.redInk, anchor: "middle" }),
  text(880, 434, "The mail is out, and nobody wrote it down", { size: 24, fill: C.text, anchor: "middle" }),
]);
console.log("✓ 1 figure");
