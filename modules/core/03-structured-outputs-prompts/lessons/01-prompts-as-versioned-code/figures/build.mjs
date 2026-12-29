#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { C, arrow, box, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const files = [["prompt.md", "What we ask"], ["schema.json", "The shape of the reply"], ["route.yaml", "The model and its settings"]];
const replies = [["#1043", "damaged"], ["#1044", "late"], ["#1045", "unclear"]];

save("release.svg", 1200, 440, "Three files make one release with the version 1bafc04f, and every saved reply carries that version.", [
  text(40, 52, "One release", { size: 24, weight: 650, fill: C.ink }),
  files.map(([name, note], i) => [
    box(40, 76 + i * 112, 380, 96, { r: 18, stroke: C.blue, fill: C.blueSoft }),
    text(68, 118 + i * 112, name, { size: 24, weight: 600, fill: C.ink, mono: true }),
    text(68, 150 + i * 112, note, { size: 20 }),
  ]),
  arrow(436, 236, 484, 236),
  text(600, 176, "Its version", { size: 22, anchor: "middle" }),
  box(500, 192, 200, 88, { r: 18, stroke: C.blueInk, fill: C.blueInk }),
  text(600, 245, "1bafc04f", { size: 27, weight: 600, fill: "#fff", anchor: "middle", mono: true }),
  arrow(716, 236, 764, 236),
  text(780, 52, "Every reply it produced", { size: 24, weight: 650, fill: C.ink }),
  replies.map(([order, reason], i) => [
    box(780, 76 + i * 112, 380, 96, { r: 18, fill: C.panel }),
    text(808, 118 + i * 112, `${order}  ${reason}`, { size: 22, weight: 600, fill: C.ink, mono: true }),
    text(808, 150 + i * 112, "1bafc04f", { size: 21, weight: 600, fill: C.blueInk, mono: true }),
  ]),
]);
console.log("✓ 1 figure");
