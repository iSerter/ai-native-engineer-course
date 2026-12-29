#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { C, arrow, box, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const code = (x, y, w = 74, h = 56) => box(x, y - h / 2, w, h, { r: 12, stroke: C.blue, fill: C.blueSoft });
const model = (x, y) => `<circle cx="${x + 32}" cy="${y}" r="31" fill="${C.violetSoft}" stroke="${C.violet}" stroke-width="3" stroke-dasharray="10 8" stroke-linecap="round"/>`;
const path = (d) => `<path d="${d}" fill="none" stroke="${C.ink}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
const row = (y, name, who, parts) => [
  text(30, y + 9, name, { size: 29, weight: 700, fill: C.ink }),
  parts,
  text(790, y + 8, who, { size: 25, fill: C.text }),
];

save("ladder.svg", 1200, 580, "Five designs, from an agent at the top to one model call at the bottom. Boxes are code and dashed circles are the model.", [
  row(60, "Agent", "The model picks every step", [
    model(230, 60), arrow(306, 48, 440, 48), arrow(440, 72, 306, 72), code(455, 60), code(543, 60), code(631, 60),
  ]),
  row(185, "Graph", "Code picks, and can go back", [
    code(225, 185), arrow(305, 185, 337, 185), model(345, 185), arrow(415, 185, 447, 185), code(455, 185), arrow(535, 185, 567, 185), code(575, 185),
    path("M492 149V135Q492 123 480 123H389Q377 123 377 135V145M368 136L377 147L386 136"),
  ]),
  row(310, "Router", "The model picks one path", [
    model(230, 310), arrow(304, 298, 440, 268), arrow(304, 310, 440, 310), arrow(304, 322, 440, 352),
    code(455, 262, 250, 36), code(455, 310, 250, 36), code(455, 358, 250, 36),
  ]),
  row(430, "Chain", "Code runs fixed steps", [
    code(225, 430), arrow(305, 430, 337, 430), model(345, 430), arrow(415, 430, 447, 430), code(455, 430), arrow(535, 430, 567, 430), model(575, 430),
  ]),
  row(525, "Call", "One step", model(230, 525)),
]);
console.log("✓ 1 figure");
