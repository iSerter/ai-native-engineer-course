#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { arrow, box, C, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const label = (x, y, words, fill, options = {}) => text(x, y, words, { size: 24, weight: 700, anchor: "middle", fill, ...options });
const model = { stroke: C.violet, fill: C.violetSoft, dash: true }, code = { stroke: C.blue, fill: C.blueSoft }, person = { stroke: C.ink, fill: "#fff" };
const step = (x, w, name, style, ink) => [box(x, 60, w, 80, style), label(x + w / 2, 108, name, ink), arrow(x + w / 2, 148, x + w / 2, 212)];
const status = (x, w, name) => [box(x, 220, w, 80, code), label(x + w / 2, 268, name, C.blueInk)];
save("one-report.svg", 1200, 380, "A report waits in the database until Mia answers, and no program waits with it", [
  label(95, 40, "Mia", C.ink), label(290, 40, "Worker 1", C.ink), label(745, 40, "Mia", C.ink), label(925, 40, "Worker 2", C.ink),
  step(20, 150, "orders", person, C.ink),
  box(190, 60, 104, 80, model), label(242, 108, "writes", C.violetInk), box(302, 60, 88, 80, code), label(346, 108, "asks", C.blueInk), arrow(290, 148, 290, 212),
  label(530, 108, "nothing runs", C.ink, { size: 28 }),
  step(670, 150, "says yes", person, C.ink),
  step(840, 170, "sends", code, C.blueInk),
  status(20, 150, "queued"), status(190, 200, "running"), status(410, 240, "waiting"), status(670, 150, "queued"), status(840, 170, "running"), status(1030, 150, "finished"),
  text(20, 350, "The status in the database", { size: 24, fill: C.ink }),
]);
console.log("✓ 1 figure");
