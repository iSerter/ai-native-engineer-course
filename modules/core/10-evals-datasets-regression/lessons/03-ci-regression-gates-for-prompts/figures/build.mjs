#!/usr/bin/env node
/** Draws this lesson's figure from the saved runs. Run: node figures/build.mjs */
import { C, box, figures, text } from "../../../../../../packages/figures/figure.mjs";
import { cases, gate, runs } from "../data/gate.mjs";

const save = figures(import.meta.dirname);
const versions = { old: [1, 2, 3].map((n) => runs[`old-${n}`]), sure: [1, 2, 3].map((n) => runs[`sure-${n}`]) };
const { broke } = gate(versions.old, versions.sure);
const misses = (i) => versions.sure.filter((run) => run[i] !== "damaged").length;
const damaged = cases.map((_, i) => i).filter((i) => cases[i].right_answer === "damaged").sort((a, b) => broke.includes(b) - broke.includes(a) || misses(b) - misses(a));
const X = (column) => 300 + column * 52;
const grid = (version, top) => version.map((run, row) => damaged.map((i, column) => {
  const x = X(column), y = top + row * 42;
  return run[i] === "damaged"
    ? `<circle cx="${x}" cy="${y}" r="13" fill="${C.blue}"/>`
    : `<path d="M${x - 10} ${y - 10}L${x + 10} ${y + 10}M${x + 10} ${y - 10}L${x - 10} ${y + 10}" stroke="${C.red}" stroke-width="5" stroke-linecap="round"/>`;
}));
const last = damaged.filter((i) => broke.includes(i)).length - 1;

save("case-by-case.svg", 1200, 430, "17 messages about broken lamps in columns, three runs in rows. Above, the old prompt: nearly all right. Below, the new line: the same five columns fail in most runs.", [
  box(X(0) - 26, 62, last * 52 + 52, 322, { r: 20, stroke: C.red, fill: C.redSoft }),
  text(X(0) + (last * 52) / 2, 414, "Broke", { size: 24, weight: 700, fill: C.redInk, anchor: "middle" }),
  text(X(16) + 13, 44, "17 messages about broken lamps", { size: 24, fill: C.text, anchor: "end" }),
  text(30, 134, "Old prompt", { size: 27, weight: 700, fill: C.ink }), text(30, 168, "3 runs", { size: 24, fill: C.text }),
  grid(versions.old, 100),
  text(30, 306, "New line", { size: 27, weight: 700, fill: C.ink }), text(30, 340, "3 runs", { size: 24, fill: C.text }),
  grid(versions.sure, 272),
]);
console.log("✓ 1 figure");
