#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { arrow, box, C, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const step = (x, w, name, what, style, ink) => [
  box(x, 150, w, 130, style),
  text(x + w / 2, 208, name, { size: 27, weight: 700, anchor: "middle", fill: ink }),
  text(x + w / 2, 246, what, { size: 22, anchor: "middle", fill: C.ink }),
];
const code = { stroke: C.blue, fill: C.blueSoft }, model = { stroke: C.violet, fill: C.violetSoft, dash: true };
const line = (d) => `<path d="${d}" fill="none" stroke="${C.ink}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
save("loop.svg", 1200, 380, "Write, check and criticize, for at most three rounds", [
  step(20, 200, "Brief", "picks documents", model, C.violetInk),
  arrow(232, 215, 288, 215),
  step(300, 190, "Write", "a report", model, C.violetInk),
  arrow(502, 215, 558, 215),
  step(570, 220, "Check", "numbers, sources", code, C.blueInk),
  arrow(802, 215, 858, 215),
  step(870, 190, "Critic", "says too much?", model, C.violetInk),
  arrow(1072, 215, 1128, 215),
  text(1140, 223, "Out", { size: 25, weight: 700, fill: C.ink }),
  line("M680 138V98"),
  line("M965 138V114Q965 98 949 98H411Q395 98 395 114V136M384 125L395 138L406 125"),
  text(680, 72, "Problems? At most 3 rounds", { size: 24, weight: 600, anchor: "middle", fill: C.ink }),
  text(600, 345, "No draft without problems? The best one goes out, or the brief.", { size: 22, anchor: "middle", fill: C.ink }),
]);
console.log("✓ 1 figure");
