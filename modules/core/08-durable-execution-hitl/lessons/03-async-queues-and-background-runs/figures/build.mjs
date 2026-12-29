#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { C, arrow, box, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const code = { stroke: C.blue, fill: C.blueSoft }, saved = { stroke: C.teal, fill: C.tealSoft }, plain = { stroke: C.line, fill: C.panel };
const place = (x, title, line, look) => [
  box(x, 90, 210, 220, { r: 22, ...look }),
  text(x + 105, 185, title, { size: 28, weight: 700, fill: C.ink, anchor: "middle" }),
  text(x + 105, 227, line, { size: 24, fill: C.text, anchor: "middle" }),
];
const label = (x, y, words) => text(x, y, words, { size: 24, fill: C.text, anchor: "middle" });

save("apart.svg", 1200, 400, "The browser asks, and the web server answers at once with job 1. The job waits in the table. A worker takes it and saves each step, and the web server reads how far it is.", [
  place(30, "Browser", "Eva", plain),
  place(340, "Web server", "Answers at once", code),
  place(650, "Jobs", "Job 1: 6 of 10", saved),
  place(960, "Worker", "Does the work", code),
  arrow(250, 160, 328, 160), arrow(330, 240, 252, 240),
  arrow(560, 160, 638, 160), arrow(640, 240, 562, 240),
  arrow(870, 160, 948, 160), arrow(950, 240, 872, 240),
  label(290, 62, "“Write”"), label(290, 350, "“Job 1”"),
  label(600, 62, "Add job 1"), label(600, 350, "6 of 10"),
  label(910, 62, "Take job 1"), label(910, 350, "Save each step"),
]);
console.log("✓ 1 figure");
