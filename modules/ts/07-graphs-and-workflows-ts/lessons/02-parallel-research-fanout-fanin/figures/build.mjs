#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { arrow, box, C, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const step = (x, y, w, h, name, what, style, ink) => [
  box(x, y, w, h, style),
  text(x + w / 2, y + h / 2 - 6, name, { size: 26, weight: 700, anchor: "middle", fill: ink }),
  text(x + w / 2, y + h / 2 + 28, what, { size: 22, anchor: "middle", fill: C.ink }),
];
const code = { stroke: C.blue, fill: C.blueSoft }, model = { stroke: C.violet, fill: C.violetSoft, dash: true }, failed = { stroke: C.red, fill: C.redSoft, dash: true };
save("parts.svg", 1200, 440, "Plan, three parts at the same time, gather, write", [
  step(20, 155, 170, 110, "Plan", "3 questions", model, C.violetInk),
  [["Late parcels", "found", model, C.violetInk], ["Returned lamps", "failed", failed, C.redInk], ["Wishes", "found", model, C.violetInk]].map(([name, what, style, ink], i) => [
    arrow(200, 210 + (i - 1) * 24, 268, 210 + (i - 1) * 120),
    step(280, 160 + (i - 1) * 130, 250, 100, name, what, style, ink),
    arrow(540, 210 + (i - 1) * 120, 608, 210 + (i - 1) * 24),
  ]),
  step(620, 155, 190, 110, "Gather", "waits for all", code, C.blueInk),
  arrow(820, 190, 908, 130),
  arrow(820, 230, 908, 290),
  step(920, 65, 260, 110, "Write", "2 found parts", model, C.violetInk),
  step(920, 245, 260, 110, "Gap line", "“could not look up”", code, C.blueInk),
]);
console.log("✓ 1 figure");
