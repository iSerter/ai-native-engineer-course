#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { C, arrow, box, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const code = { stroke: C.blue, fill: C.blueSoft }, saved = { stroke: C.teal, fill: C.tealSoft }, action = { stroke: C.amber, fill: C.amberSoft };
const step = (x, w, label, look) => [
  box(x, 110, w, 100, { r: 18, ...look }),
  text(x + w / 2, 169, label, { size: 25, weight: 600, fill: C.ink, anchor: "middle" }),
];

save("two-runs.svg", 1200, 400, "The first run saves the question and ends at 17:00. Nothing runs for 16 hours. At 9:00 the answer starts a second run, which checks the order again and pays.", [
  text(30, 70, "First run, 17:00", { size: 26, weight: 600, fill: C.ink }),
  step(30, 130, "Ask", code), arrow(170, 160, 208, 160),
  step(220, 130, "Stop", code),
  `<path d="M372 160H658" fill="none" stroke="${C.line}" stroke-width="4" stroke-dasharray="2 14" stroke-linecap="round"/>`,
  text(515, 130, "16 hours", { size: 26, weight: 600, fill: C.ink, anchor: "middle" }),
  text(515, 204, "Nothing runs", { size: 24, fill: C.text, anchor: "middle" }),
  text(680, 70, "Second run, 9:00", { size: 26, weight: 600, fill: C.ink }),
  step(680, 130, "Answer", code), arrow(820, 160, 858, 160),
  step(870, 150, "Look again", code), arrow(1030, 160, 1068, 160),
  step(1080, 90, "Pay", action),
  `<path d="M95 222V310H208M196 298L208 310L196 322" fill="none" stroke="${C.ink}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
  box(220, 260, 800, 100, { r: 18, ...saved }),
  text(620, 319, "Saved: order 1107, $267, damaged, waiting", { size: 26, weight: 600, fill: C.ink, anchor: "middle" }),
  `<path d="M745 248V222M733 234L745 222L757 234" fill="none" stroke="${C.ink}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
]);
console.log("✓ 1 figure");
