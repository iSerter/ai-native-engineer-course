#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { arrow, box, C, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const label = (x, y, value, more = {}) => text(x, y, value, { size: 23, anchor: "middle", fill: C.ink, ...more });
save("one-draft-one-task.svg", 1200, 300, "One draft, two clicks, one task", [
  box(20, 95, 180, 110, { stroke: C.violet, fill: C.violetSoft, dash: true }),
  text(110, 159, "Model", { size: 29, weight: 700, anchor: "middle", fill: C.violetInk }),
  arrow(212, 150, 288, 150),
  label(250, 130, "prepares", { size: 20 }),
  box(300, 80, 230, 140, { stroke: C.blue, fill: C.blueSoft }),
  text(415, 142, "Draft", { size: 29, weight: 700, anchor: "middle", fill: C.blueInk }),
  label(415, 184, "7f3a"),
  arrow(542, 112, 618, 112),
  arrow(542, 188, 618, 188),
  [70, 156].map((y) => [box(630, y, 170, 74, { stroke: C.ink, fill: "#FFFFFF" }), text(715, y + 46, "Create", { size: 25, weight: 600, anchor: "middle", fill: C.ink })]),
  arrow(812, 107, 958, 107),
  arrow(812, 193, 958, 193),
  label(885, 88, "task:7f3a"),
  label(885, 226, "task:7f3a"),
  box(970, 80, 210, 140, { stroke: C.amber, fill: C.amberSoft }),
  text(1075, 142, "Tracker", { size: 29, weight: 700, anchor: "middle", fill: C.amberInk }),
  label(1075, 184, "AT-3, once"),
  label(715, 272, "Mia presses twice"),
]);
console.log("✓ 1 figure");
