#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { arrow, box, C, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const step = (x, w, name, what, style, ink) => [
  box(x, 100, w, 130, style),
  text(x + w / 2, 158, name, { size: 27, weight: 700, anchor: "middle", fill: ink }),
  text(x + w / 2, 196, what, { size: 22, anchor: "middle", fill: C.ink }),
];
const code = { stroke: C.blue, fill: C.blueSoft };
const between = (x, count) => [arrow(x, 165, x + 76, 165), text(x + 38, 142, count, { size: 24, weight: 700, anchor: "middle", fill: C.ink })];
save("smaller.svg", 1200, 300, "Each step makes the pile smaller", [
  text(20, 60, "SH4471 becomes SH-4471", { size: 24, weight: 600, fill: C.blueInk }),
  step(20, 200, "asInTexts", "one spelling", code, C.blueInk),
  arrow(232, 165, 308, 165),
  step(320, 200, "Search", "of 427 texts", code, C.blueInk),
  between(532, "≤ 20"),
  step(620, 200, "Model", "sorts them", { stroke: C.violet, fill: C.violetSoft, dash: true }, C.violetInk),
  between(832, "5"),
  step(920, 260, "Limit", "1,500 tokens", code, C.blueInk),
  text(720, 275, "slow or down? keep the order", { size: 22, anchor: "middle", fill: C.ink }),
]);
console.log("✓ 1 figure");
