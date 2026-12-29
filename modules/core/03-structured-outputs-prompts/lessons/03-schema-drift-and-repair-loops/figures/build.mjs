#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { C, arrow, box, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const lines = (x, y, words, style) => words.map((w, i) => text(x, y + i * 32, w, { size: 24, weight: 600, fill: C.ink, anchor: "middle", ...style }));

save("two-questions.svg", 1200, 430, "Check whether a reply followed the rules the model was given, then ask whether the code knows the reason.", [
  box(40, 80, 170, 120, { stroke: C.violet, fill: C.violetSoft, dash: true }),
  lines(125, 148, ["Reply"]),
  arrow(222, 140, 264, 140),
  box(276, 80, 330, 120, { stroke: C.blue, fill: C.blueSoft }),
  lines(441, 132, ["Did it follow the rules", "the model was given?"]),
  arrow(618, 140, 688, 140),
  text(653, 122, "Yes", { size: 21, anchor: "middle" }),
  box(700, 80, 260, 120, { stroke: C.blue, fill: C.blueSoft }),
  lines(830, 132, ["Does our code", "know the reason?"]),
  arrow(972, 140, 1034, 140),
  text(1003, 122, "Yes", { size: 21, anchor: "middle" }),
  box(1046, 80, 114, 120, { stroke: C.amber, fill: C.amberSoft }),
  lines(1103, 148, ["Act"], { fill: C.amberInk }),
  arrow(441, 212, 441, 272),
  text(458, 250, "No, a slip", { size: 21 }),
  box(276, 284, 330, 106, { stroke: C.blue, fill: C.blueSoft }),
  lines(441, 345, ["Ask once more"]),
  arrow(830, 212, 830, 272),
  text(847, 250, "No, drift", { size: 21 }),
  box(660, 284, 340, 106, { stroke: C.red, fill: C.redSoft }),
  lines(830, 330, ["Alert someone,", "send it to a person"], { fill: C.redInk }),
]);
console.log("✓ 1 figure");
