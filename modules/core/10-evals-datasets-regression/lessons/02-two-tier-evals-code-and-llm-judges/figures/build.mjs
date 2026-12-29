#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { C, arrow, box, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const down = (x) => `<path d="M${x} 222V288M${x - 12} 276L${x} 288L${x + 12} 276" fill="none" stroke="${C.red}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
const mid = (x, y, words, size = 24, bold = false) => text(x, y, words, { size, weight: bold ? 700 : 400, fill: bold ? C.ink : C.text, anchor: "middle" });

save("two-tiers.svg", 1200, 400, "40 letters go to the code checks, which stop 10. The other 30 go to the model judge, which stops 10 more. 20 letters pass.", [
  box(30, 90, 160, 120, { r: 18, stroke: C.line, fill: C.panel }), mid(110, 145, "40", 34, true), mid(110, 180, "letters"),
  arrow(200, 150, 268, 150),
  box(280, 70, 270, 150, { r: 18, stroke: C.blue, fill: C.blueSoft }), mid(415, 135, "Code", 30, true), mid(415, 175, "5 facts"),
  arrow(560, 150, 638, 150), mid(599, 130, "30", 26, true),
  box(650, 70, 270, 150, { r: 75, stroke: C.violet, fill: C.violetSoft, dash: true }), mid(785, 135, "Judge", 30, true), mid(785, 175, "4 questions"),
  arrow(930, 150, 998, 150),
  box(1010, 90, 160, 120, { r: 18, stroke: C.blue, fill: C.blueSoft }), mid(1090, 145, "20", 34, true), mid(1090, 180, "pass"),
  down(415), down(785),
  box(300, 300, 230, 70, { r: 16, stroke: C.red, fill: C.redSoft }), mid(415, 344, "10 stopped", 26, true),
  box(670, 300, 230, 70, { r: 16, stroke: C.red, fill: C.redSoft }), mid(785, 344, "10 stopped", 26, true),
]);
console.log("✓ 1 figure");
