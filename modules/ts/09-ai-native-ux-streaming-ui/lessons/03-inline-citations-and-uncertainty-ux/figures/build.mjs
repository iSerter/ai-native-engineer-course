#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { arrow, box, C, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const model = { stroke: C.violet, fill: C.violetSoft, dash: true };
const head = (x, y, words, fill = C.ink, anchor = "start") => text(x, y, words, { size: 25, weight: 700, fill, anchor });
const line = (x, y, words, fill = C.ink, anchor = "start") => text(x, y, words, { size: 23, fill, anchor });
save("three-checks.svg", 1200, 480, "Code checks the quote and the numbers, and a person checks the meaning", [
  head(20, 40, "The model writes"),
  box(20, 60, 420, 120, model), head(45, 105, "The sentence", C.violetInk), line(45, 145, "Late parcels: about 22%"),
  box(20, 330, 420, 120, model), head(45, 375, "Its quote", C.violetInk), line(45, 415, "41 of 180 messages"),
  arrow(230, 235, 230, 188), arrow(230, 275, 230, 322), line(250, 263, "Mia: is it the same?"),
  arrow(448, 120, 752, 120), head(600, 100, "code: no 22 here", C.redInk, "middle"),
  arrow(448, 390, 752, 390), head(600, 370, "code: it's there", C.blueInk, "middle"),
  head(760, 40, "The document D1"),
  box(760, 60, 420, 390, { stroke: C.ink, fill: "#fff" }),
  line(790, 125, "Customer messages, November"), box(784, 190, 260, 44, { stroke: C.blueSoft, fill: C.blueSoft, r: 6 }), line(790, 220, "41 of 180 messages"), line(790, 262, "in November were about"), line(790, 304, "late parcels. Most of them"), line(790, 346, "came from …"),
]);
console.log("✓ 1 figure");
