#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { C, arrow, box, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const bold = (x, y, s, fill = C.ink) => text(x, y, s, { size: 25, weight: 600, fill, anchor: "middle" });
const head = (x, s) => text(x, 50, s, { size: 25, weight: 600, fill: C.ink });
const copy = (x, y, name) => [box(x, y, 210, 110, { stroke: C.amber, fill: C.amberSoft }), bold(x + 105, y + 63, name)];
const plan = (x, y) => [box(x, y, 130, 56, { r: 14, stroke: C.teal, fill: C.tealSoft, width: 2.5 }), text(x + 65, y + 36, "Plan", { size: 23, weight: 600, fill: C.tealInk, anchor: "middle" })];

save("any-copy.svg", 1200, 380, "With plans in memory only copy A knows the plan. With one database, both copies can find it.", [
  head(40, "Plans in memory"),
  copy(40, 90, "Copy A"),
  plan(290, 117),
  copy(40, 230, "Copy B"),
  text(290, 294, "“No open plan”", { size: 25, weight: 600, fill: C.redInk }),
  `<path d="M560 40V340" stroke="${C.line}" stroke-width="2"/>`,
  head(630, "Plans in a database"),
  copy(630, 90, "Copy A"),
  copy(630, 230, "Copy B"),
  arrow(856, 145, 934, 180),
  arrow(856, 285, 934, 250),
  box(950, 130, 210, 170, { stroke: C.ink }),
  bold(1055, 172, "Database"),
  plan(990, 205),
]);
console.log("✓ 1 figure");
