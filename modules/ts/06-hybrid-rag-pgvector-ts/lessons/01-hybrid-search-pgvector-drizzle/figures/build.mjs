#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { arrow, box, C, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const written = (y, who, what) => [
  text(20, y - 14, who, { size: 24, fill: C.ink }),
  box(20, y, 290, 84, { stroke: C.ink, fill: "#FFFFFF" }),
  text(165, y + 52, what, { size: 30, weight: 700, anchor: "middle", fill: C.ink }),
];
const word = (y) => [box(840, y, 230, 84, { stroke: C.blue, fill: C.blueSoft }), text(955, y + 52, "SH4471", { size: 30, weight: 700, anchor: "middle", fill: C.blueInk })];
save("same-word.svg", 1200, 330, "Both sides go through the same function", [
  written(50, "In the document", "SH-4471"),
  written(220, "In the question", "SH 4471"),
  arrow(326, 92, 438, 92),
  arrow(326, 262, 438, 262),
  box(450, 40, 250, 274, { stroke: C.blue, fill: C.blueSoft }),
  text(575, 186, "asWords", { size: 32, weight: 700, anchor: "middle", fill: C.blueInk }),
  arrow(716, 92, 828, 92),
  arrow(716, 262, 828, 262),
  word(50),
  word(220),
  text(955, 187, "the same word", { size: 24, weight: 600, anchor: "middle", fill: C.ink }),
]);
console.log("✓ 1 figure");
