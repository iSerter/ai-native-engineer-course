#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { arrow, box, C, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const rows = [["Claude", "anthropic.ts", 70], ["GPT", "openai.ts", 200], ["Local model", "ollama.ts", 330]];
save("one-suite.svg", 1200, 500, "Three adapters, one test suite, one function", [
  box(390, 24, 330, 440, { r: 28, fill: "none", stroke: C.line }),
  text(555, 446, "the same tests for all", { size: 25, weight: 700, anchor: "middle", fill: C.ink }),
  rows.map(([model, file, y]) => [
    box(40, y, 230, 80, { stroke: C.violet, fill: C.violetSoft, dash: true }),
    text(155, y + 49, model, { size: 27, weight: 700, anchor: "middle", fill: C.violetInk }),
    arrow(282, y + 40, 414, y + 40),
    box(430, y, 250, 80, { stroke: C.blue, fill: C.blueSoft }),
    text(555, y + 49, file, { size: 27, weight: 700, anchor: "middle", fill: C.blueInk }),
  ]),
  arrow(732, 240, 850, 240),
  box(870, 165, 290, 150, { stroke: C.blue, fill: C.blueSoft }),
  text(1015, 230, "callModel", { size: 30, weight: 700, anchor: "middle", fill: C.blueInk }),
  text(1015, 276, "one kind of reply", { size: 25, anchor: "middle", fill: C.ink }),
]);
console.log("✓ 1 figure");
