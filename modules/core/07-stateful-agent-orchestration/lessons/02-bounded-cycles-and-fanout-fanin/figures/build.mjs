#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { C, arrow, box, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const code = (x, y, w, label) => [
  box(x, y - 45, w, 90, { r: 16, stroke: C.blue, fill: C.blueSoft }),
  text(x + w / 2, y + 9, label, { size: 25, weight: 600, fill: C.ink, anchor: "middle" }),
];
const model = (x, y, w, h, label) => [
  box(x, y - h / 2, w, h, { r: h / 2, stroke: C.violet, fill: C.violetSoft, dash: true }),
  text(x + w / 2, y + 9, label, { size: 25, weight: 600, fill: C.ink, anchor: "middle" }),
];
const line = (d) => `<path d="${d}" fill="none" stroke="${C.ink}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;

save("graph.svg", 1200, 440, "A workflow: get, read with ten workers, count, write, check, send. The check can send a draft back to the writer.", [
  code(20, 210, 110, "Get"),
  [-1, 0, 1].map((i) => [
    arrow(138, 210 + i * 22, 206, 210 + i * 92),
    model(218, 210 + i * 92, 130, 66, "Read"),
    arrow(356, 210 + i * 92, 424, 210 + i * 22),
  ]),
  text(283, 385, "10 at a time", { size: 24, fill: C.text, anchor: "middle" }),
  code(436, 210, 130, "Count"), arrow(574, 210, 612, 210),
  arrow(501, 264, 501, 322),
  text(501, 354, "Stop", { size: 25, weight: 600, fill: C.ink, anchor: "middle" }),
  text(501, 385, "Too many missing", { size: 24, fill: C.text, anchor: "middle" }),
  model(624, 210, 150, 90, "Write"), arrow(784, 210, 822, 210),
  code(834, 210, 130, "Check"), arrow(972, 210, 1046, 210),
  code(1058, 210, 122, "Send"),
  line("M899 156V116Q899 100 883 100H715Q699 100 699 116V150M688 139L699 152L710 139"),
  text(799, 80, "Up to 3 rounds", { size: 24, fill: C.text, anchor: "middle" }),
  line("M899 264V324Q899 340 915 340H1103Q1119 340 1119 324V268M1108 279L1119 266L1130 279"),
  text(1009, 375, "Then without a text", { size: 24, fill: C.text, anchor: "middle" }),
]);
console.log("✓ 1 figure");
