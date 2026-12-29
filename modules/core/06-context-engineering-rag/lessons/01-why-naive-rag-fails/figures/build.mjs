#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { C, arrow, box, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const lane = (y, question, found, note, good) => [
  box(20, y, 420, 130, { stroke: C.line, fill: C.surface }),
  question.map((line, i) => text(48, y + 74 + (i - (question.length - 1) / 2) * 36, line, { size: 27, weight: 600, fill: C.ink })),
  arrow(456, y + 65, 584, y + 65),
  box(600, y, 580, 130, good ? { stroke: C.teal, fill: C.tealSoft } : { stroke: C.red, fill: C.redSoft }),
  text(632, y + 56, found, { size: 29, weight: 700, fill: C.ink }),
  text(632, y + 98, note, { size: 25, fill: good ? C.text : C.redInk }),
];

save("two-questions.svg", 1200, 400, "A question in the customer's words finds the right page. A question with a part number finds the wrong part.", [
  text(20, 44, "The question", { size: 24, fill: C.text }),
  text(600, 44, "First result", { size: 24, fill: C.text }),
  lane(70, ["“it’s burnt out,", "how do I swap it”"], "Changing the bulb", "The right page", true),
  lane(230, ["“Do you have SH-4471?”"], "Base for the Fjord lamp", "The right part is in 68th place", false),
]);
console.log("✓ 1 figure");
