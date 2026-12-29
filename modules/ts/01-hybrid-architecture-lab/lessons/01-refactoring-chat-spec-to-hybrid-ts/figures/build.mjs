#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { arrow, box, C, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const card = (x, title, lines, style, ink) => [
  box(x, 90, 320, 300, style),
  text(x + 32, 142, title, { size: 28, weight: 700, fill: ink }),
  lines.map((line, i) => text(x + 32, 200 + i * 44, line, { size: 25, fill: C.ink })),
];
save("before-and-after.svg", 1200, 480, "Code before the model, the model, and code after it", [
  card(40, "Before", ["Mia's own documents", "One of three briefs", "left for today?"], { stroke: C.blue, fill: C.blueSoft }, C.blueInk),
  arrow(372, 240, 428, 240),
  card(440, "Model", ["Points with quotes", "What is missing"], { stroke: C.violet, fill: C.violetSoft, dash: true }, C.violetInk),
  arrow(772, 240, 828, 240),
  card(840, "After", ["Is the quote real?", "At most four points", "Write the sources"], { stroke: C.blue, fill: C.blueSoft }, C.blueInk),
  text(200, 440, "rules 1 and 2", { size: 24, anchor: "middle" }),
  text(600, 440, "only reading", { size: 24, anchor: "middle" }),
  text(1000, 440, "rules 4 and 5", { size: 24, anchor: "middle" }),
]);
console.log("✓ 1 figure");
