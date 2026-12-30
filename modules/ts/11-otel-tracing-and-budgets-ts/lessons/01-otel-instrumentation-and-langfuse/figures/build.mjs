#!/usr/bin/env node
/** Draws this lesson's figures. Run: node figures/build.mjs */
import { readFileSync } from "node:fs";
import { arrow, box, C, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const model = { stroke: C.violet, fill: C.violetSoft, dash: true, r: 12 }, code = { stroke: C.blue, fill: C.blueSoft }, bad = { stroke: C.red, fill: C.redSoft, dash: true, r: 12 }, person = { stroke: C.ink, fill: "#fff" };
const X = 250, PER_S = 900 / 6.8;
/** One model call, with the times of the recorded report. */
const call = (row, from, ms, words, style = model, ink = C.violetInk) => [box(X + from * PER_S, 58 + row * 62, (ms / 1000) * PER_S - 4, 44, style), text(X + (from + ms / 2000) * PER_S - 2, 58 + row * 62 + 30, words, { size: 21, fill: ink, anchor: "middle", weight: 600 })];
const name = (row, words) => text(30, 58 + row * 62 + 30, words, { size: 23, fill: C.ink });
const { calls } = JSON.parse(readFileSync(new URL("../lab/solution/replies/traced.json", import.meta.url), "utf8")), [plan, lamps, late1, wish, late2, writer, critic] = calls.map((one) => one.ms);
const parts = plan / 1000, write = parts + (late1 + late2) / 1000 + 0.03, check = write + writer / 1000;
const s = (ms) => `${(ms / 1000).toFixed(1)} s`;
save("trace.svg", 1200, 470, "One report as a trace: the planner, three parts side by side, the writer and the critic, over 6.8 seconds.", [
  name(0, "Planner"), call(0, 0, plan, s(plan)),
  name(1, "Returned lamps"), call(1, parts, lamps, s(lamps)),
  name(2, "Late parcels"), call(2, parts, late1, "rejected", bad, C.redInk), call(2, parts + late1 / 1000, late2, s(late2)),
  name(3, "Customers' wishes"), call(3, parts, wish, s(wish)),
  name(4, "Writer"), call(4, write, writer, s(writer)),
  name(5, "Critic"), call(5, check, critic, s(critic)),
  `<path d="M${X} 440H${X + 900}" stroke="${C.line}" stroke-width="3"/>`,
  ...[0, 2, 4, 6].map((at) => [`<path d="M${X + at * PER_S} 434V446" stroke="${C.line}" stroke-width="3"/>`, text(X + at * PER_S + 8, 464, `${at} s`, { size: 20 })]),
]);
const head = (x, y, words, fill = C.ink) => text(x, y, words, { size: 27, weight: 700, fill, anchor: "middle" });
const line = (x, y, words, fill = C.ink) => text(x, y, words, { size: 23, fill, anchor: "middle" });
save("queue.svg", 1200, 330, "The request stores its place in the trace in the row of the job, and the worker continues the same trace.", [
  text(40, 50, "One trace", { size: 25, weight: 700, fill: C.ink }),
  box(20, 70, 1160, 230, { stroke: C.ink, fill: "#fff" }),
  box(60, 120, 270, 130, code), head(195, 175, "POST /reports", C.blueInk), line(195, 215, "writes its place"),
  arrow(340, 185, 432, 185),
  box(440, 120, 320, 130, code), head(600, 175, "Row in the queue", C.blueInk), text(600, 215, "trace: 00-0ec5f8c5…", { size: 22, fill: C.ink, anchor: "middle", mono: true }),
  arrow(770, 185, 862, 185),
  box(870, 120, 270, 130, code), head(1005, 175, "Worker", C.blueInk), line(1005, 215, "goes on from there"),
]);
console.log("✓ 2 figures");
