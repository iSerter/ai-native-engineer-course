#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { C, box, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const list = [
  ["1", "Task"], ["2", "Question"], ["3", "November's returns"], ["4", "December's returns"], ["5", "80 readings"], ["6", "Counts: 14", "good"], ["7", "Lamps sent out"],
  ["8", "Draft: 15", "bad"], ["9", "Problems"], ["10", "Draft: 15", "bad"], ["11", "Problems"], ["12", "Draft: 15", "bad"], ["13", "Problems"],
];
const look = { good: { stroke: C.blue, fill: C.blueSoft }, bad: { stroke: C.red, fill: C.redSoft }, plain: { stroke: C.line, fill: C.panel } };
const rows = [["counts", "14 damaged in December", "good"], ["draft", "\"15 in December...\"", "bad"], ["wrong", "15 is not one of our numbers", "plain"], ["rounds", "3", "plain"]];

save("list-or-fields.svg", 1200, 700, "Left: a list of 13 messages with the count in the middle and rejected drafts at the end. Right: named fields with one count and one draft.", [
  text(30, 48, "A list of messages", { size: 28, weight: 700, fill: C.ink }),
  list.map(([n, label, kind = "plain"], i) => [
    box(70, 72 + i * 47, 420, 39, { r: 10, ...look[kind] }),
    text(56, 100 + i * 47, n, { size: 22, fill: C.text, anchor: "end" }),
    text(90, 100 + i * 47, label, { size: 23, weight: kind === "plain" ? 400 : 700, fill: C.ink }),
  ]),
  text(620, 48, "Named fields", { size: 28, weight: 700, fill: C.ink }),
  rows.map(([name, value, kind], i) => [
    box(620, 72 + i * 118, 550, 100, { r: 16, ...look[kind] }),
    text(646, 131 + i * 118, name, { size: 25, weight: 700, fill: C.ink, mono: true }),
    text(790, 131 + i * 118, value, { size: 24, fill: C.ink }),
  ]),
  text(620, 590, "The subject line reads counts.", { size: 25, fill: C.text }),
  text(620, 626, "It never sees the draft.", { size: 25, fill: C.text }),
]);
console.log("✓ 1 figure");
