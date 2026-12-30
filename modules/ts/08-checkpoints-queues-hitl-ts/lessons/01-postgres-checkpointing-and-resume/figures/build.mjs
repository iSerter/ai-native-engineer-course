#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { arrow, box, C, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const label = (x, y, words, fill, options = {}) => text(x, y, words, { size: 24, weight: 700, anchor: "middle", fill, ...options });
const model = { stroke: C.violet, fill: C.violetSoft, dash: true }, code = { stroke: C.blue, fill: C.blueSoft }, dead = { stroke: C.red, fill: C.redSoft, dash: true };
const step = (x, y, w, name, style, ink) => [box(x, y, w, 70, style), label(x + w / 2, y + 43, name, ink)];
save("two-lives.svg", 1200, 470, "The first process dies, and the second one goes on with the saved steps", [
  text(20, 62, "Process 1", { size: 26, weight: 700, fill: C.ink }),
  step(190, 20, 130, "Plan", model, C.violetInk),
  step(340, 20, 130, "Part 1", model, C.violetInk),
  step(490, 20, 130, "Part 2", model, C.violetInk),
  step(640, 20, 130, "Part 3", dead, C.redInk),
  label(850, 63, "killed", C.redInk, { size: 28 }),
  [255, 405, 555].map((x) => arrow(x, 98, x, 172)),
  text(20, 232, "PostgreSQL", { size: 26, weight: 700, fill: C.blueInk }),
  box(190, 180, 430, 90, code),
  label(405, 234, "plan, part 1, part 2", C.blueInk),
  arrow(630, 225, 705, 372),
  text(20, 422, "Process 2", { size: 26, weight: 700, fill: C.ink }),
  step(640, 380, 130, "Part 3", model, C.violetInk),
  arrow(778, 415, 812, 415),
  step(820, 380, 130, "Write", model, C.violetInk),
  arrow(958, 415, 992, 415),
  step(1000, 380, 130, "Critic", model, C.violetInk),
]);
console.log("✓ 1 figure");
