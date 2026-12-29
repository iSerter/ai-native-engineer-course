#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { C, arrow, box, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const rows = [
  ["Who is the customer?", "Our code", "from the sign-in", false],
  ["How much did it cost?", "Our code", "from the database", false],
  ["Which order do they mean?", "Only the model", "from their message", true],
  ["Why are they writing?", "Only the model", "from their message", true],
];
save("who-knows.svg", 1200, 470, "Our code knows who the customer is and what the order cost. Only the model can say which order they mean and why.", [
  text(40, 50, "The question", { size: 22 }),
  text(640, 50, "Who can answer it", { size: 22 }),
  rows.map(([question, who, how, model], i) => {
    const y = 74 + i * 94;
    return [
      box(40, y, 480, 78, { r: 18, fill: C.panel }),
      text(68, y + 48, question, { size: 26, weight: 600, fill: C.ink }),
      arrow(538, y + 39, 622, y + 39),
      box(640, y, 520, 78, { r: 18, stroke: model ? C.violet : C.blue, fill: model ? C.violetSoft : C.blueSoft, dash: model }),
      text(668, y + 48, who, { size: 26, weight: 600, fill: C.ink }),
      text(1132, y + 48, how, { size: 23, anchor: "end" }),
    ];
  }),
]);
console.log("✓ 1 figure");
