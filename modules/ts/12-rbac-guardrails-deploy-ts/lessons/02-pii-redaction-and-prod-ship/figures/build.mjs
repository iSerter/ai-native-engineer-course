#!/usr/bin/env node
/** Draws this lesson's figures. Run: node figures/build.mjs */
import { arrow, box, C, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const code = { stroke: C.blue, fill: C.blueSoft }, model = { stroke: C.violet, fill: C.violetSoft, dash: true, r: 12 }, outside = { stroke: C.ink };
const head = (x, y, words, fill = C.ink) => text(x, y, words, { size: 25, weight: 700, fill, anchor: "middle" });
const line = (x, y, words) => text(x, y, words, { size: 22, fill: C.ink, anchor: "middle" });
/** What comes in, the rule in our code, and what is left. */
const row = (y, [a, b], [c, d], [e, f], look = outside, ink = C.ink) => [
  box(30, y, 320, 100, look), head(190, y + 43, a, ink), line(190, y + 76, b), arrow(362, y + 50, 418, y + 50),
  box(430, y, 340, 100, code), head(600, y + 43, c, C.blueInk), line(600, y + 76, d), arrow(782, y + 50, 838, y + 50),
  box(850, y, 320, 100, outside), head(1010, y + 43, e), line(1010, y + 76, f),
];
save("doors.svg", 1200, 400, "An error goes through reasonOf(), and the log gets its kind and its place. SIGTERM goes through leave(), and everybody gets an answer. A new prompt goes through placeOf(), and 5% of the people get it.", [
  row(20, ["An error", "with a customer's name"], ["reasonOf()", "what kind, and where"], ["The log", "TypeError in src/mail.ts:11"]),
  row(150, ["SIGTERM", "11:00, release"], ["leave()", "finish, then go"], ["Everybody", "gets their answer"]),
  row(280, ["A new prompt", "nobody has used it yet"], ["placeOf()", "0 to 99 for each person"], ["5% of the people", "get it first"], model, C.violetInk),
]);
const step = (x, w, a, b, look = code, ink = C.blueInk) => [box(x, 60, w, 130, look), head(x + w / 2, 115, a, ink), line(x + w / 2, 152, b)];
save("leave.svg", 1200, 250, "1. /ready says no. 2. Wait 5 seconds, and still answer. 3. Nobody new gets in. 4. The last answers go out, for at most 20 seconds. 5. The process ends.", [
  step(20, 200, "/ready: 503", "at once"), arrow(226, 125, 262, 125),
  step(268, 220, "Wait", "and still answer"), arrow(494, 125, 530, 125),
  step(536, 200, "Close", "nobody new"), arrow(742, 125, 778, 125),
  step(784, 220, "Last answers", "20 s at most"), arrow(1010, 125, 1046, 125),
  box(1052, 60, 128, 130, outside), head(1116, 134, "End"),
]);
console.log("✓ 2 figures");
