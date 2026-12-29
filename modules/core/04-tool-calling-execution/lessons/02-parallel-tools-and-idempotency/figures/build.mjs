#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { C, arrow, box, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const call = (y, id, quote) => [
  box(40, y, 440, 130, { stroke: C.violet, fill: C.violetSoft, dash: true }),
  text(72, y + 54, id, { size: 26, weight: 600, fill: C.ink }),
  text(72, y + 96, quote, { size: 23 }),
];
save("one-key.svg", 1200, 380, "Two calls with different IDs and quotes get the same key from our code, so one refund is paid.", [
  call(40, "call_1", "“the shade came cracked”"),
  call(210, "call_2", "“came cracked”"),
  arrow(496, 105, 600, 160),
  arrow(496, 275, 600, 220),
  box(616, 125, 270, 130, { stroke: C.blue, fill: C.blueSoft }),
  text(751, 179, "refund:1043", { size: 26, weight: 600, fill: C.ink, anchor: "middle" }),
  text(751, 221, "one key", { size: 23, anchor: "middle" }),
  arrow(902, 190, 960, 190),
  box(976, 125, 184, 130, { stroke: C.amber, fill: C.amberSoft }),
  text(1068, 179, "$89", { size: 32, weight: 600, fill: C.amberInk, anchor: "middle" }),
  text(1068, 221, "paid once", { size: 23, anchor: "middle" }),
]);
console.log("✓ 1 figure");
