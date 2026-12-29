#!/usr/bin/env node
/** Draws this lesson's figures. Run: node figures/build.mjs */
import { C, box, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const teal = { stroke: C.teal, fill: C.tealSoft };
const grey = { stroke: C.line, fill: C.panel };
const mid = (x, w, y, words, style = {}) => text(x + w / 2, y, words, { anchor: "middle", size: 21, weight: 600, fill: C.ink, ...style });

// 4,096 tokens is 1,000 px wide
const row = (y, title, note, parts) => [
  text(40, y - 22, title, { size: 24, weight: 650, fill: C.ink }),
  text(1160, y - 22, note, { size: 21, anchor: "end" }),
  parts.map(([x, w, words, style, ink]) => [box(x + 1.5, y, w - 5, 100, { r: 16, ...style }), mid(x, w - 5, y + 58, words, ink)]),
];
save("falls-off.svg", 1200, 480, "At the 16th customer message the whole chat fits. At the 17th, the first message, with order 1043, is dropped.", [
  row(90, "16th customer message", "4,051 of 4,096 tokens", [
    [40, 640, "Policy and products", grey],
    [680, 130, "1043", teal, { fill: C.tealInk }],
    [810, 340, "The rest of the chat", grey],
  ]),
  row(300, "17th customer message", "4,129 needed, 4,082 sent", [
    [40, 640, "Policy and products", grey],
    [810, 350, "The rest of the chat", grey],
  ]),
  box(681.5, 372, 125, 84, { r: 16, stroke: C.red, fill: C.redSoft }),
  text(744, 421, "1043", { size: 21, weight: 600, fill: C.redInk, anchor: "middle" }),
  text(826, 432, "Dropped without an error", { size: 21, weight: 600, fill: C.redInk }),
]);

const reuse = (y, title, note, parts) => [
  text(40, y - 22, title, { size: 24, weight: 650, fill: C.ink }),
  text(1160, y - 22, note, { size: 22, weight: 600, anchor: "end", fill: C.ink }),
  parts.map(([x, w, words, kept]) => [box(x + 1.5, y, w - 5, 90, { r: 16, ...(kept ? teal : grey) }), mid(x, w - 5, y + 53, words, { fill: kept ? C.tealInk : C.ink })]),
];
save("same-start.svg", 1200, 430, "With the time at the start almost nothing is reused. With the time at the end almost everything is.", [
  reuse(80, "Time at the start", "18 tokens reused, about 11 s to read", [
    [40, 120, "Time", false],
    [160, 560, "Policy and products", false],
    [720, 280, "Chat", false],
    [1000, 160, "Question", false],
  ]),
  reuse(270, "Time at the end", "3,528 tokens reused, 0.2 s to read", [
    [40, 560, "Policy and products", true],
    [600, 280, "Chat", true],
    [880, 120, "Time", false],
    [1000, 160, "Question", false],
  ]),
  box(40, 392, 24, 24, { r: 6, ...teal }),
  text(76, 411, "Reused from the last request", { size: 20 }),
  box(390, 392, 24, 24, { r: 6, ...grey }),
  text(426, 411, "Read again", { size: 20 }),
]);
console.log("✓ 2 figures");
