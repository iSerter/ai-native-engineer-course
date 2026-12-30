#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { arrow, box, C, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const model = { stroke: C.violet, fill: C.violetSoft, dash: true }, code = { stroke: C.blue, fill: C.blueSoft }, bad = { stroke: C.red, fill: C.redSoft }, person = { stroke: C.ink, fill: "#fff" };
const head = (x, y, words, fill = C.ink) => text(x, y, words, { size: 27, weight: 700, fill, anchor: "middle" });
const line = (x, y, words, fill = C.ink) => text(x, y, words, { size: 23, fill, anchor: "middle" });
save("two-tiers.svg", 1200, 460, "Code stops 14 of 90 briefs, a judge stops 16 more, and 60 are good. People have tested the judge.", [
  box(20, 160, 200, 120, model), head(120, 210, "90 briefs", C.violetInk), line(120, 250, "from the model"),
  arrow(230, 220, 292, 220),
  box(300, 160, 240, 120, code), head(420, 210, "Code", C.blueInk), line(420, 250, "checks the facts"),
  arrow(550, 220, 642, 220), line(596, 200, "76"),
  box(650, 160, 260, 120, model), head(780, 210, "The judge", C.violetInk), line(780, 250, "checks the meaning"),
  arrow(920, 220, 982, 220),
  box(990, 160, 190, 120, code), head(1085, 210, "60", C.blueInk), line(1085, 250, "are good"),
  arrow(420, 288, 420, 342), box(300, 350, 240, 90, bad), head(420, 387, "14", C.redInk), line(420, 420, "stopped"),
  arrow(780, 288, 780, 342), box(650, 350, 260, 90, bad), head(780, 387, "16", C.redInk), line(780, 420, "stopped"),
  box(560, 20, 440, 70, person), line(780, 64, "People: 100 labelled sentences"), arrow(780, 98, 780, 152),
]);
console.log("✓ 1 figure");
