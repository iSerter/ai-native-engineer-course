#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { arrow, box, C, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const model = { stroke: C.violet, fill: C.violetSoft, dash: true }, code = { stroke: C.blue, fill: C.blueSoft }, bad = { stroke: C.red, fill: C.redSoft }, person = { stroke: C.ink, fill: "#fff" };
const head = (x, y, words, fill = C.ink) => text(x, y, words, { size: 27, weight: 700, fill, anchor: "middle" });
const line = (x, y, words, fill = C.ink) => text(x, y, words, { size: 23, fill, anchor: "middle" });
save("gate.svg", 1200, 400, "A pull request: code looks if the change can matter, both versions answer 30 questions six times, and the gate compares them question by question.", [
  box(20, 140, 200, 120, person), head(120, 190, "Pull request"), line(120, 230, "one new line"),
  arrow(230, 200, 272, 200),
  box(280, 140, 210, 120, code), head(385, 190, "Can it matter?", C.blueInk), line(385, 230, "changed.ts"),
  arrow(498, 180, 542, 110), arrow(498, 220, 542, 290),
  box(550, 40, 230, 120, model), head(665, 90, "Old version", C.violetInk), line(665, 130, "30 questions × 6"),
  box(550, 240, 230, 120, model), head(665, 290, "New version", C.violetInk), line(665, 330, "30 questions × 6"),
  arrow(788, 110, 832, 180), arrow(788, 290, 832, 220),
  box(840, 140, 190, 120, code), head(935, 190, "The gate", C.blueInk), line(935, 230, "by question"),
  arrow(1036, 180, 1062, 130), arrow(1036, 220, 1062, 270),
  box(1040, 40, 140, 80, person), head(1110, 90, "Merge"),
  box(1040, 280, 140, 80, bad), head(1110, 330, "Blocked", C.redInk),
]);
console.log("✓ 1 figure");
