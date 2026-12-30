#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { arrow, box, C, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
save("say-what-was-wrong.svg", 1200, 470, "Say what was wrong, once", [
  box(40, 60, 300, 130, { stroke: C.violet, fill: C.violetSoft, dash: true }),
  text(190, 135, "Small model", { size: 29, weight: 700, anchor: "middle", fill: C.violetInk }),
  arrow(352, 125, 468, 125),
  text(410, 104, "reply", { size: 23, anchor: "middle", fill: C.ink }),
  box(480, 60, 300, 130, { stroke: C.blue, fill: C.blueSoft }),
  text(630, 135, "Check", { size: 29, weight: 700, anchor: "middle", fill: C.blueInk }),
  arrow(792, 125, 868, 125),
  box(880, 60, 280, 130, { stroke: C.blue, fill: C.blueSoft }),
  text(1020, 135, "Brief", { size: 29, weight: 700, anchor: "middle", fill: C.blueInk }),
  arrow(560, 202, 560, 268),
  box(300, 280, 400, 130, { stroke: C.red, fill: C.redSoft }),
  text(500, 330, "What was wrong", { size: 27, weight: 700, anchor: "middle", fill: C.redInk }),
  text(500, 374, "points.1.claim: at most 12 words", { size: 22, anchor: "middle", fill: C.ink }),
  arrow(288, 345, 190, 202),
  text(200, 330, "once", { size: 24, weight: 700, anchor: "end", fill: C.ink }),
  arrow(735, 202, 868, 330),
  text(822, 252, "still wrong", { size: 23, fill: C.ink }),
  box(880, 280, 280, 130, { stroke: C.blue, fill: C.blueSoft }),
  text(1020, 330, "Partial brief", { size: 27, weight: 700, anchor: "middle", fill: C.blueInk }),
  text(1020, 374, "the points that pass", { size: 22, anchor: "middle", fill: C.ink }),
]);
console.log("✓ 1 figure");
