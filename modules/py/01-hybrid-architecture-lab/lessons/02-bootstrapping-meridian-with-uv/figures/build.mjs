#!/usr/bin/env node
/** Draws this lesson's figures. Run: node figures/build.mjs */
import { arrow, box, C, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const line = (x, y1, y2, color) => `<path d="M${x} ${y1}V${y2}" stroke="${color}" stroke-width="3" stroke-dasharray="4 8" stroke-linecap="round"/>`;
const bar = (x, y, w, style) => box(x, y, w, 56, { r: 14, ...style });
const blue = { stroke: C.blue, fill: C.blueSoft }, red = { stroke: C.red, fill: C.redSoft }, violet = { stroke: C.violet, fill: C.violetSoft, dash: true };

// 1. What an envelope holds
save("envelope.svg", 1200, 400, "An envelope around the whole request. It holds an ID, a deadline and one ending.", [
  box(40, 90, 1120, 200, blue),
  text(72, 66, "Envelope", { size: 28, weight: 700, fill: C.blueInk }),
  [["Read the request", 72, {}], ["Ask the model", 342, violet], ["Check the reply", 612, {}], ["Count", 882, {}]].map(([label, x, style], i) => [
    box(x, 140, 236, 100, { fill: "#fff", ...style }), text(x + 118, 199, label, { size: 25, fill: C.ink, anchor: "middle", weight: 600 }),
    i < 3 ? arrow(x + 240, 190, x + 266, 190) : "",
  ]),
  text(40, 346, "an ID from the start", { size: 25, fill: C.ink }),
  text(600, 346, "one deadline for everything", { size: 25, fill: C.ink, anchor: "middle" }),
  text(1160, 346, "one ending, one record", { size: 25, fill: C.ink, anchor: "end" }),
]);

// 2. A blocked event loop. One second is 300 pixels.
const X = 200, s = 300;
save("blocked-loop.svg", 1200, 560, "With a blocking call, Mia's deadline at 0.9 seconds passes and Omar waits 2.8 seconds. With a thread, Omar's answer comes at once and Mia's deadline works.", [
  text(40, 58, "The call blocks the event loop", { size: 28, weight: 700, fill: C.redInk }),
  text(40, 126, "Mia"), bar(X, 90, 3 * s, red), text(X + 0.9 * s + 24, 126, "blocking call, 3 s", { size: 23, fill: C.ink }),
  text(40, 206, "Omar"), bar(X + 0.2 * s, 170, 2.8 * s, { fill: "#fff" }), text(X + 0.9 * s + 24, 206, "waits 2.8 s for an answer that takes 3 ms", { size: 23, fill: C.ink }),
  text(40, 318, "The call has its own thread", { size: 28, weight: 700, fill: C.blueInk }),
  text(40, 386, "Mia"), bar(X, 350, 0.9 * s, blue), text(X + 24, 386, "waits", { size: 23, fill: C.ink }), text(X + 0.9 * s + 20, 386, "“too late”, at 0.9 s", { size: 23, fill: C.ink }),
  text(40, 466, "Omar"), bar(X + 0.2 * s, 430, 14, blue), text(X + 0.2 * s + 32, 466, "“22”, at once", { size: 23, fill: C.ink }),
  line(X + 0.9 * s, 78, 242, C.ink), line(X + 0.9 * s, 338, 500, C.ink),
  text(X + 0.9 * s, 532, "Mia's deadline (demo: ten times faster)", { size: 23, anchor: "middle", fill: C.ink }),
]);
console.log("✓ 2 figures");
