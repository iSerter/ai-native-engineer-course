#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { box, C, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const line = (x, y, words, options = {}) => text(x, y, words, { size: 24, fill: C.ink, ...options });
const model = { stroke: C.violet, fill: C.violetSoft, dash: true }, code = { stroke: C.blue, fill: C.blueSoft }, person = { stroke: C.ink, fill: "#fff" };
const said = (y, words, style, x, w) => [box(x, y, w, 58, style), line(x + w / 2, y + 37, words, { anchor: "middle", fill: style === model ? C.violetInk : C.ink })];
save("list-and-thing.svg", 1200, 540, "A chat is a list of messages, a page can show one thing and its state", [
  line(20, 40, "Chat: a list", { size: 28, weight: 700 }),
  said(70, "Write a review for Omar", person, 190, 330),
  said(148, "Review, 3 sentences", model, 20, 330),
  said(226, "Leave out the Saturdays", person, 190, 330),
  said(304, "Review, 2 sentences", model, 20, 330),
  said(382, "Send it", person, 390, 130),
  line(20, 420, "Which one?", { size: 28, weight: 700, fill: C.redInk }),
  line(640, 40, "Page: a thing", { size: 28, weight: 700 }),
  box(640, 70, 540, 358, { stroke: C.blue, fill: "#fff" }),
  line(670, 120, "Review of November", { size: 28, weight: 700 }),
  box(990, 86, 160, 50, code), line(1070, 119, "waiting", { anchor: "middle", weight: 700, fill: C.blueInk }),
  box(670, 160, 480, 100, model),
  line(690, 200, "41 of 180 messages were about", { fill: C.violetInk }), line(690, 236, "late parcels. 22 lamps came back.", { fill: C.violetInk }),
  line(670, 308, "Sources: D1, D3", { fill: C.blueInk }), line(1150, 308, "For: Omar", { anchor: "end", fill: C.blueInk }),
  box(670, 340, 160, 58, code), line(750, 377, "Send", { anchor: "middle", weight: 700, fill: C.blueInk }),
  box(850, 340, 200, 58, code), line(950, 377, "Don't send", { anchor: "middle", weight: 700, fill: C.blueInk }),
  box(640, 456, 540, 58, person), line(670, 493, "Ask for something new"),
]);
console.log("✓ 1 figure");
