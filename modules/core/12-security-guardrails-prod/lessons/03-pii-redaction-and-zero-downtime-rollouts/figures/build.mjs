#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { arrow, box, C, figures, text } from "../../../../../../packages/figures/figure.mjs";
import { version_for } from "../data/rollout.mjs";

const save = figures(import.meta.dirname);
const lines = (x, y, list, style) => list.map((line, i) => text(x, y + i * 36, line, { size: 25, fill: C.ink, ...style }));
const reached = Array.from({ length: 2000 }, (_, i) => version_for(i + 1, { rollout: "prompt-13", percent: 5, now: 12, next: 13 }) === 13);
const dots = reached.map((yes, i) => `<rect x="${770 + (i % 80) * 4.9}" y="${(330 + Math.floor(i / 80) * 6.2).toFixed(1)}" width="3.7" height="5" fill="${yes ? C.blue : C.line}"/>`);
save("small-reach.svg", 1200, 560, "Only a few facts of a message reach the log, and only a few customers get a new prompt first.", [
  text(40, 44, "Data", { size: 28, weight: 700, fill: C.ink }),
  box(40, 70, 400, 170, { fill: C.panel }), lines(68, 118, ["Order 1043 came cracked.", "Anna Visser,", "14 Linden Street"]),
  arrow(452, 155, 508, 155),
  box(520, 95, 170, 120, { stroke: C.blue, fill: C.blueSoft }), text(605, 150, "What do", { size: 25, weight: 600, fill: C.ink, anchor: "middle" }), text(605, 184, "we need?", { size: 25, weight: 600, fill: C.ink, anchor: "middle" }),
  arrow(702, 155, 758, 155),
  box(770, 70, 390, 170, { stroke: C.teal, fill: C.tealSoft }), text(798, 118, "Log", { size: 25, weight: 700, fill: C.tealInk }), lines(798, 154, ["customer 7, order 1043,", "54 characters"]),
  text(40, 304, "Change", { size: 28, weight: 700, fill: C.ink }),
  box(40, 330, 400, 150, { fill: C.panel }), lines(68, 398, ["Prompt, version 13"]), text(68, 434, "passed its tests", { size: 23 }),
  arrow(452, 405, 508, 405),
  box(520, 345, 170, 120, { stroke: C.blue, fill: C.blueSoft }), text(605, 420, "5%", { size: 42, weight: 700, fill: C.ink, anchor: "middle" }),
  arrow(702, 405, 758, 405),
  dots,
  text(770, 526, `${reached.filter(Boolean).length} of 2,000 customers`, { size: 25, weight: 600, fill: C.blueInk }),
]);
console.log("✓ 1 figure");
