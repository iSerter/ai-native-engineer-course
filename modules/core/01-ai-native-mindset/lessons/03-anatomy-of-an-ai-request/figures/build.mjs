#!/usr/bin/env node
/** Draws this lesson's figures. Run: node figures/build.mjs */
import { C, arrow, box, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);

const W = 180;
const x = (i) => 40 + i * 188;
const stages = [
  ["Input", ["Who is asking,", "and for what?"], C.blue, C.blueInk, "Sign in"],
  ["Context", ["Load the facts,", "apply the rules"], C.teal, C.tealInk, "Not eligible"],
  ["Model", ["Read the", "message"], C.violet, C.violetInk, "No reply"],
  ["Validation", ["Can we trust", "this reply?"], C.blue, C.blueInk, "Turned down"],
  ["Action", ["Refund, once"], C.amber, C.amberInk, "Not paid"],
];

save("six-stages.svg", 1200, 500, "Six stages; only the model is a guess, and every path ends in a saved record", [
  stages.map(([name, sub, stroke, ink, stop], i) => {
    const model = name === "Model";
    return [
      box(x(i) + 1.5, 50, W - 24, 190, { stroke, fill: model ? C.violetSoft : "#fff", dash: model, r: model ? 48 : 18 }),
      text(x(i) + W / 2 - 10, 104, name, { size: 25, weight: 650, fill: ink, anchor: "middle" }),
      sub.map((s, n) => text(x(i) + W / 2 - 10, 152 + n * 27, s, { size: 19, anchor: "middle" })),
      arrow(x(i) + W - 16, 145, x(i) + W + 4, 145),
      arrow(x(i) + W / 2 - 10, 254, x(i) + W / 2 - 10, 366, C.red),
      text(x(i) + W / 2 + 4, 312, stop, { size: 19, weight: 500, fill: C.redInk }),
    ];
  }),
  // State runs under everything: whatever happens, a record is saved
  `<path d="M${x(5) + 1.5} 68a18 18 0 0 1 18-18H1142a18 18 0 0 1 18 18V442a18 18 0 0 1-18 18H58a18 18 0 0 1-18-18V398a18 18 0 0 1 18-18H${x(5) - 16}a18 18 0 0 0 18-18Z" fill="${C.tealSoft}" stroke="${C.teal}" stroke-width="3"/>`,
  text(x(5) + 90, 104, "State", { size: 25, weight: 650, fill: C.tealInk, anchor: "middle" }),
  text(x(5) + 90, 152, "Save what", { size: 19, anchor: "middle" }),
  text(x(5) + 90, 179, "happened", { size: 19, anchor: "middle" }),
  text(72, 429, "Every path ends here: one record, with the name of the stage that stopped", { size: 22, weight: 500, fill: C.ink }),
]);
console.log("✓ 1 figure");
