#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { box, C, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const X = 60, SECOND = 21, at = (seconds) => X + seconds * SECOND;
const line = (x, y1, y2, color) => `<path d="M${x} ${y1} V${y2}" stroke="${color}" stroke-width="3" />`;
save("one-deadline.svg", 1200, 500, "A model that needs 50 seconds, without and with an envelope", [
  text(X, 50, "Without an envelope", { size: 28, weight: 700, fill: C.ink }),
  box(X, 80, 10 * SECOND, 76, { r: 12, fill: C.violetSoft, stroke: C.violet, dash: true }),
  box(at(10), 80, 40 * SECOND, 76, { r: 12, fill: C.redSoft, stroke: C.red, dash: true }),
  text(at(5), 127, "model", { size: 25, anchor: "middle", fill: C.violetInk }),
  text(at(30), 127, "the model works on, for nobody", { size: 25, anchor: "middle", fill: C.redInk }),
  text(X, 290, "With an envelope", { size: 28, weight: 700, fill: C.ink }),
  box(X, 320, 9 * SECOND, 76, { r: 12, fill: C.violetSoft, stroke: C.violet, dash: true }),
  text(at(4.5), 367, "model", { size: 25, anchor: "middle", fill: C.violetInk }),
  text(at(10) + 24, 367, "9 s: the server stops, answers and leaves a record", { size: 25, fill: C.blueInk }),
  line(at(10), 72, 240, C.ink),
  line(at(10), 308, 420, C.ink),
  text(at(10), 456, "10 s: the page gives up", { size: 25, anchor: "middle", fill: C.ink }),
  text(at(50), 200, "50 s", { size: 25, anchor: "end" }),
]);
console.log("✓ 1 figure");
