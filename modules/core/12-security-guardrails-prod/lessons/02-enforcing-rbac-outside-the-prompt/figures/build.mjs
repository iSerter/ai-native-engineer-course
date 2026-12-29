#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { arrow, box, C, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const card = (x, y, w, h, size, lines, style) => [
  box(x, y, w, h, style),
  lines.map((line, i) => text(x + w / 2, y + h / 2 + size * 0.36 + (i - (lines.length - 1) / 2) * size * 1.35, line, { size, weight: 600, fill: C.ink, anchor: "middle" })),
];
const line = (d) => `<path d="${d}" fill="none" stroke="${C.blue}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;
save("around-the-model.svg", 1200, 480, "The sign-in goes around the model, straight to the check. The model only names the tool and the order.", [
  card(40, 250, 200, 140, 28, ["Sam"], { fill: C.panel }),
  arrow(252, 320, 338, 320),
  text(295, 366, "types", { size: 23, anchor: "middle" }),
  card(350, 250, 240, 140, 28, ["Model"], { stroke: C.violet, fill: C.violetSoft, dash: true }),
  arrow(602, 320, 718, 320),
  text(660, 366, "tool, order", { size: 23, anchor: "middle" }),
  card(730, 230, 210, 180, 27, ["May they?", "Table of", "rights"], { stroke: C.blue, fill: C.blueSoft }),
  arrow(952, 320, 1008, 320),
  card(1020, 250, 140, 140, 28, ["Tool"], { stroke: C.amber, fill: C.amberSoft }),
  line("M140 238V110H835V216M819 200L835 217L851 200"),
  text(487, 84, "Who is it? The sign-in knows.", { size: 28, weight: 700, fill: C.blueInk, anchor: "middle" }),
  text(487, 452, "What do they want? The model reads that.", { size: 26, weight: 600, fill: C.violetInk, anchor: "middle" }),
]);
console.log("✓ 1 figure");
