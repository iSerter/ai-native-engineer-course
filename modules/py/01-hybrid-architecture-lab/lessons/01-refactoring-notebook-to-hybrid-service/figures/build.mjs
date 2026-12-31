#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { arrow, box, C, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const blue = { stroke: C.blue, fill: C.blueSoft }, violet = { stroke: C.violet, fill: C.violetSoft, dash: true };
save("read-then-count.svg", 1200, 470, "The model reads the question and writes a query. Code checks it and counts the orders.", [
  box(40, 36, 1120, 84, { fill: C.panel, stroke: C.panel }),
  text(600, 88, "“How much money did we refund for lamps that came back in November?”", { size: 27, fill: C.ink, anchor: "middle" }),
  arrow(200, 128, 200, 172),
  box(40, 184, 320, 210, violet),
  text(72, 236, "Model", { size: 28, weight: 700, fill: C.violetInk }),
  text(72, 290, "What does the", { size: 25, fill: C.ink }), text(72, 326, "person want to know?", { size: 25, fill: C.ink }),
  arrow(372, 289, 428, 289),
  box(440, 184, 320, 210),
  text(472, 236, "Query", { size: 28, weight: 700, fill: C.ink }),
  text(472, 290, "measure: refunds", { size: 23, mono: true, fill: C.ink }), text(472, 326, "month:   2026-11", { size: 23, mono: true, fill: C.ink }),
  arrow(772, 289, 828, 289),
  box(840, 184, 320, 210, blue),
  text(872, 236, "Code", { size: 28, weight: 700, fill: C.blueInk }),
  text(872, 290, "$2,373.00", { size: 34, weight: 700, fill: C.ink }), text(872, 336, "from these 22 orders", { size: 25, fill: C.ink }),
  text(200, 438, "reads", { anchor: "middle" }), text(600, 438, "no field for a number", { anchor: "middle" }), text(1000, 438, "checks and counts", { anchor: "middle" }),
]);
console.log("✓ 1 figure");
