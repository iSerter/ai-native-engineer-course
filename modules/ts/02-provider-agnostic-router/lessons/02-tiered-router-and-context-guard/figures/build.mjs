#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { arrow, box, C, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const code = (x, y, w, title, line) => [
  box(x, y, w, 130, { stroke: C.blue, fill: C.blueSoft }),
  text(x + w / 2, y + 57, title, { size: 27, weight: 700, anchor: "middle", fill: C.blueInk }),
  text(x + w / 2, y + 96, line, { size: 23, anchor: "middle", fill: C.ink }),
];
const model = (x, y, w, title) => [
  box(x, y, w, 130, { stroke: C.violet, fill: C.violetSoft, dash: true }),
  text(x + w / 2, y + 74, title, { size: 27, weight: 700, anchor: "middle", fill: C.violetInk }),
];
save("two-checks.svg", 1200, 470, "One check before the model and one after it", [
  code(30, 40, 250, "What fits?", "whole documents"),
  arrow(292, 105, 352, 105),
  model(366, 40, 220, "Small model"),
  arrow(598, 105, 658, 105),
  code(672, 40, 250, "Good enough?", "shape and quotes"),
  arrow(934, 105, 994, 105),
  box(1008, 40, 162, 130, { stroke: C.line }),
  text(1089, 114, "Brief", { size: 27, weight: 700, anchor: "middle", fill: C.ink }),
  arrow(155, 182, 155, 282),
  text(172, 240, "the rest", { size: 23, fill: C.ink }),
  box(30, 296, 250, 130, { stroke: C.line }),
  text(155, 353, "Not read", { size: 27, weight: 700, anchor: "middle", fill: C.ink }),
  text(155, 392, "shown on the page", { size: 23, anchor: "middle", fill: C.ink }),
  arrow(762, 182, 762, 282),
  text(712, 240, "no", { size: 23, fill: C.ink }),
  arrow(832, 284, 832, 184),
  text(849, 240, "its reply", { size: 23, fill: C.ink }),
  model(687, 296, 220, "Large model"),
]);
console.log("✓ 1 figure");
