#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { C, arrow, box, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const list = (x, w, title, rows) => [
  text(x, 40, title, { size: 26, weight: 700, fill: C.ink }),
  rows.map(([label, right], i) => [
    box(x, 62 + i * 66, w, 54, right ? { r: 14, stroke: C.teal, fill: C.tealSoft } : { r: 14, stroke: C.line, fill: C.surface }),
    text(x + 20, 62 + i * 66 + 35, `${i + 1}`, { size: 22, fill: C.text }),
    text(x + 54, 62 + i * 66 + 35, label, { size: 22, weight: right ? 700 : 500, fill: C.ink }),
  ]),
];

save("two-lists.svg", 1200, 400, "Two lists are merged into one. The right part, SH-4471, is second by words and not among the first by meaning. It is fourth in the merged list.", [
  list(20, 300, "By meaning", [["Shade SH-4673"], ["Dimmer SW-1356"], ["Dimmer SW-9857"], ["Dimmer SW-7100"], ["Shade SH-4340"]]),
  list(350, 330, "By words", [["Which model do I have?"], ["Shade SH-4471", true], ["Returning something"], ["Arrived damaged"], ["My parcel is late"]]),
  arrow(700, 222, 800, 222),
  list(830, 350, "Merged by place", [["Shade SH-4673"], ["Which model do I have?"], ["Dimmer SW-1356"], ["Shade SH-4471", true], ["Dimmer SW-9857"]]),
]);
console.log("✓ 1 figure");
