#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { arrow, box, C, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const person = (x, y, name) => [box(x, y, 120, 70, { stroke: C.ink, fill: "#FFFFFF" }), text(x + 60, y + 44, name, { size: 25, weight: 600, anchor: "middle", fill: C.ink })];
const server = (x, y, name, h = 90) => [
  box(x, y, 200, h, { stroke: C.blue, fill: C.blueSoft }),
  text(x + 100, y + h / 2 - 6, "Server", { size: 25, weight: 700, anchor: "middle", fill: C.blueInk }),
  text(x + 100, y + h / 2 + 26, name, { size: 22, anchor: "middle", fill: C.ink }),
];
save("one-each.svg", 1200, 380, "One server for everybody, or one for each request", [
  text(20, 40, "One for everybody", { size: 26, weight: 700, fill: C.redInk }),
  person(20, 90, "Omar"),
  person(20, 240, "Mia"),
  arrow(152, 125, 238, 170),
  arrow(152, 275, 238, 230),
  server(250, 145, "for Omar", 110),
  text(350, 300, "Mia gets D4", { size: 23, weight: 600, anchor: "middle", fill: C.redInk }),
  text(560, 40, "One for each request", { size: 26, weight: 700, fill: C.blueInk }),
  person(560, 90, "Omar"),
  person(560, 240, "Mia"),
  arrow(692, 125, 738, 125),
  arrow(692, 275, 738, 275),
  server(750, 80, "for Omar"),
  server(750, 230, "for Mia"),
  arrow(962, 125, 1008, 165),
  arrow(962, 275, 1008, 235),
  box(1020, 140, 160, 120, { stroke: C.ink, fill: "#FFFFFF" }),
  text(1100, 208, "Database", { size: 25, weight: 700, anchor: "middle", fill: C.ink }),
]);
console.log("✓ 1 figure");
