#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { C, arrow, box, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const lines = (x, y, rows, { fill = C.ink } = {}) => rows.map((row, i) => text(x, y + i * 31, row, { size: 25, weight: 600, fill, anchor: "middle" }));
save("before-the-line.svg", 1200, 400, "The model prepares, code checks and returns errors that say what to fix, the customer confirms, and only then is the refund paid.", [
  text(462, 38, "Mistakes cost nothing here", { size: 24, weight: 600, fill: C.ink, anchor: "middle" }),
  `<path d="M42 68V54H882V68" fill="none" stroke="${C.ink}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
  box(40, 80, 230, 120, { stroke: C.violet, fill: C.violetSoft, dash: true }),
  lines(155, 148, ["Model prepares"]),
  arrow(286, 140, 346, 140),
  box(362, 80, 200, 120, { stroke: C.blue, fill: C.blueSoft }),
  lines(462, 148, ["Code checks"]),
  arrow(578, 140, 638, 140),
  text(608, 118, "OK", { size: 22, anchor: "middle" }),
  box(654, 80, 230, 120, { fill: C.panel }),
  lines(769, 134, ["Customer reads", "the plan"]),
  arrow(900, 140, 976, 140),
  text(938, 118, "Yes", { size: 22, anchor: "middle" }),
  box(992, 80, 168, 120, { stroke: C.amber, fill: C.amberSoft }),
  lines(1076, 148, ["Paid"], { fill: C.amberInk }),
  arrow(462, 216, 462, 264),
  box(292, 280, 340, 90, { stroke: C.red, fill: C.redSoft }),
  lines(462, 333, ["Error: what to fix"], { fill: C.redInk }),
  `<path d="M276 325H155" stroke="${C.ink}" stroke-width="3" stroke-linecap="round"/>`,
  arrow(155, 325, 155, 216),
]);
console.log("✓ 1 figure");
