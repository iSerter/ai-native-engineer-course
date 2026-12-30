#!/usr/bin/env node
/** Draws this lesson's figures. Run: node figures/build.mjs */
import { arrow, box, C, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const code = { stroke: C.blue, fill: C.blueSoft }, model = { stroke: C.violet, fill: C.violetSoft, dash: true, r: 12 };
/** One small square for each person: full with an answer, red without one. */
const row = (y, name, answered) => [
  text(30, y + 48, name, { size: 25, weight: 600, fill: C.ink }),
  ...Array.from({ length: 40 }, (_, i) => box(430 + (i % 20) * 29, y + Math.floor(i / 20) * 34, 23, 26, i < answered ? { stroke: C.ink, fill: C.ink, r: 4 } : { stroke: C.red, fill: C.redSoft, r: 4 })),
  text(1030, y + 48, `${answered} of 40`, { size: 30, weight: 700, fill: answered < 40 ? C.redInk : C.ink }),
];
save("rush.svg", 1200, 370, "40 questions at the same moment. Nobody waits: 10 answers. Everybody waits exactly 1 second: 30 answers. One second and a random part: 40 answers.", [
  row(40, "Nobody waits", 10), row(150, "Everybody waits 1 second", 30), row(260, "1 second, and a random part", 40),
]);
const head = (x, y, words, fill = C.ink) => text(x, y, words, { size: 27, weight: 700, fill, anchor: "middle" });
const line = (x, y, words) => text(x, y, words, { size: 23, fill: C.ink, anchor: "middle" });
save("reserve.svg", 1200, 230, "Reserve 20,000 tokens, write the report, then count the real 12,683 tokens.", [
  box(30, 50, 320, 130, code), head(190, 105, "Reserve 20,000", C.blueInk), line(190, 145, "or refuse the report"),
  arrow(362, 115, 428, 115),
  box(440, 50, 320, 130, model), head(600, 105, "Write the report", C.violetInk), line(600, 145, "seven model calls"),
  arrow(772, 115, 838, 115),
  box(850, 50, 320, 130, code), head(1010, 105, "Count 12,683", C.blueInk), line(1010, 145, "and give back 7,317"),
]);
console.log("✓ 2 figures");
