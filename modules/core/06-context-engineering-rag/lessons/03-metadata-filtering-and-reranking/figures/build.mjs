#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { C, arrow, box, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const steps = [
  ["423", "texts", 300, { stroke: C.line, fill: C.panel }],
  ["26", "can fit this lamp", 220, { stroke: C.blue, fill: C.blueSoft }],
  ["20", "found, at most", 160, { stroke: C.blue, fill: C.blueSoft }],
  ["5", "for the model", 110, { stroke: C.teal, fill: C.tealSoft }],
];
const names = ["Filter", "Search", "Sort"];
const x = (i) => 20 + i * 320;

save("funnel.svg", 1200, 400, "Four boxes that get smaller: 423 texts, 26 that can fit this lamp, up to 20 found by the searches, and 5 for the model.", [
  steps.map(([count, , h, colours], i) => [
    box(x(i), 170 - h / 2, 200, h, { r: 22, ...colours }),
    text(x(i) + 100, 186, count, { size: 48, weight: 700, fill: C.ink, anchor: "middle" }),
    text(x(i) + 100, 372, steps[i][1], { size: 23, fill: C.text, anchor: "middle" }),
  ]),
  names.map((name, i) => [
    arrow(x(i) + 212, 170, x(i + 1) - 12, 170),
    text(x(i) + 260, 140, name, { size: 24, weight: 600, fill: C.ink, anchor: "middle" }),
  ]),
]);
console.log("✓ 1 figure");
