#!/usr/bin/env node
/** Draws this lesson's figures. Run: node figures/build.mjs */
import { C, arrow, box, figures, text } from "../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);

// Where each possible answer meets the frame. Only the middle one gets through.
const answers = [130, 205, 280, 355, 430];

save("inside-code.svg", 1200, 560, "The model inside your code: many answers, one gets out", [
  box(330, 50, 540, 460, { r: 44, stroke: C.blue, width: 6 }),
  text(372, 104, "Your code", { size: 26, weight: 600, fill: C.blueInk }),
  `<circle cx="560" cy="290" r="130" fill="${C.violetSoft}" stroke="${C.violet}" stroke-width="3" stroke-dasharray="12 10" stroke-linecap="round"/>`,
  text(560, 300, "Model", { size: 30, weight: 600, fill: C.violetInk, anchor: "middle" }),
  answers.map((y) => {
    const end = y === 280 ? 290 : y;
    return `<path d="M690 290C740 290 760 ${end} 820 ${end}" fill="none" stroke="${end === 290 ? C.ink : C.muted}" stroke-width="3" stroke-linecap="round"${end === 290 ? "" : ' stroke-dasharray="3 11"'}/>${end === 290 ? "" : `<path d="M832 ${end - 16}v32" stroke="${C.red}" stroke-width="5" stroke-linecap="round"/>`}`;
  }),
  arrow(820, 290, 940, 290),
  arrow(270, 290, 420, 290),
  text(40, 282, "Message", { size: 26, weight: 600, fill: C.ink }),
  text(40, 316, "“…came cracked”", { size: 21 }),
  text(960, 282, "Checked reply", { size: 26, weight: 600, fill: C.ink }),
  text(960, 316, "Quote found", { size: 21 }),
]);
console.log("✓ 1 figure");
