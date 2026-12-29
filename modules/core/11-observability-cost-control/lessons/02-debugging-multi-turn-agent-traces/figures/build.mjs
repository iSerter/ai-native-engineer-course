#!/usr/bin/env node
/** Draws this lesson's figure from the recorded steps. Run: node figures/build.mjs */
import { C, box, figures, text } from "../../../../../../packages/figures/figure.mjs";
import { tokens_in } from "../../01-opentelemetry-genai-conventions/data/trace.mjs";
import { hotel } from "../data/read.mjs";

const save = figures(import.meta.dirname);
const { steps } = hotel("before")[0];
const did = ["Look up the orders", "Ask the carrier", "Ask the carrier again", "Prepare the refund", "Answer"];
const X = 440, scale = 710 / 19255, base = tokens_in(steps[0]), list = tokens_in(steps[1]) - base;
save("carried-along.svg", 1200, 430, "Input tokens of five model calls. The first is short. Each of the other four carries the same long list of orders.", [
  steps.map((step, i) => {
    const y = 30 + i * 66, total = tokens_in(step), w = base * scale;
    return [
      text(30, y + 33, did[i], { size: 25, fill: C.ink }),
      box(X, y, w, 48, { r: 8, stroke: C.muted, fill: C.panel }),
      i ? [box(X + w, y, list * scale, 48, { r: 8, stroke: C.teal, fill: C.tealSoft }), text(X + w + (list * scale) / 2, y + 33, "240 orders", { size: 24, weight: 600, fill: C.tealInk, anchor: "middle" })] : [],
      text(X - 24, y + 33, total.toLocaleString("en-US"), { size: 25, weight: 700, fill: C.ink, anchor: "end" }),
    ];
  }),
  box(X, 376, 26, 26, { r: 6, stroke: C.muted, fill: C.panel }), text(X + 38, 397, "Instructions, message and earlier steps", { size: 23 }),
  text(X - 24, 397, "Input tokens", { size: 23, anchor: "end" }),
]);
console.log("✓ 1 figure");
