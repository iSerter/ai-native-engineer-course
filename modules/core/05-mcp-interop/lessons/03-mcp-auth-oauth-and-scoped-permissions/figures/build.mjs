#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { C, box, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const rows = [
  ["Who", "Everybody", "Customer 7"],
  ["Where", "Every server", "The refunds server"],
  ["What", "Every job", "Reading refunds"],
  ["Until", "For ever", "15 minutes from now"],
];
const y = (i) => 158 + i * 62;
const card = (x, w, title, column, colours, fill) => [
  box(x, 30, w, 340, { r: 24, ...colours }),
  text(x + 34, 84, title, { size: 30, weight: 700, fill: C.ink }),
  rows.map((row, i) => text(x + 34, y(i), row[column], { size: 26, weight: 600, fill })),
];

save("key-and-token.svg", 1200, 400, "A key works for everybody, everywhere, for every job and for ever. A token has a limit on each of the four.", [
  rows.map((row, i) => text(40, y(i), row[0], { size: 24, fill: C.text })),
  card(170, 440, "The key", 1, { stroke: C.red, fill: C.redSoft }, C.redInk),
  card(660, 500, "The token", 2, { stroke: C.blue, fill: C.blueSoft }, C.ink),
]);
console.log("✓ 1 figure");
