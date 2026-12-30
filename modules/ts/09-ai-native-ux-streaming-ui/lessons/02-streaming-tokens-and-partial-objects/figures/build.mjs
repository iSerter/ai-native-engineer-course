#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { arrow, box, C, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const label = (x, y, words, fill = C.ink, options = {}) => text(x, y, words, { size: 25, weight: 700, anchor: "middle", fill, ...options });
const small = (x, y, words, fill = C.ink) => text(x, y, words, { size: 23, anchor: "middle", fill });
const model = { stroke: C.violet, fill: C.violetSoft, dash: true }, code = { stroke: C.blue, fill: C.blueSoft };
const wrote = (x, w, words) => [box(x, 60, w, 80, model), text(x + w / 2, 108, words, { size: 23, anchor: "middle", fill: C.violetInk })];
const state = (x, name, ...lines) => [box(x, 230, 270, 170, code), label(x + 135, 275, name, C.blueInk), ...lines.map((words, i) => small(x + 135, 318 + i * 34, words))];
save("whole-states.svg", 1200, 460, "The model writes JSON in pieces, and code turns them into whole states for the page", [
  text(20, 40, "The model writes", { size: 25, weight: 700, fill: C.ink }),
  wrote(320, 240, '{"points": [{"cla'), wrote(570, 330, 'im": "Late parcels …"}, {'), wrote(910, 270, '"claim": … }]}'),
  arrow(735, 148, 735, 222), arrow(1045, 148, 1045, 222),
  text(20, 200, "The page shows", { size: 25, weight: 700, fill: C.ink }),
  state(20, "searching"), state(320, "writing", "5 documents", "no point yet"), state(620, "writing", "5 documents", "1 point"), state(920, "done", "4 points", "what is missing"),
  text(20, 440, "Each state is whole. It replaces the one before it.", { size: 25, fill: C.ink }),
]);
console.log("✓ 1 figure");
