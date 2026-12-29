#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { arrow, box, C, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const card = (x, y, w, h, size, lines, style) => [
  box(x, y, w, h, style),
  lines.map((line, i) => text(x + w / 2, y + h / 2 + size * 0.36 + (i - (lines.length - 1) / 2) * size * 1.35, line, { size, weight: 600, fill: C.ink, anchor: "middle" })),
];
const PLAIN = { fill: C.panel }, MODEL = { stroke: C.violet, fill: C.violetSoft, dash: true }, CODE = { stroke: C.blue, fill: C.blueSoft }, ACTION = { stroke: C.amber, fill: C.amberSoft };
save("what-it-can-reach.svg", 1200, 560, "With an open tool, a model that obeys the attacker can pay all six orders. With a form and checks in code, it can pay only the attacker's own new lamp.", [
  text(40, 44, "An open tool", { size: 28, weight: 700, fill: C.ink }),
  card(40, 80, 250, 130, 26, ["All five", "messages"], PLAIN),
  arrow(300, 145, 372, 145),
  card(384, 80, 230, 130, 28, ["Model"], MODEL),
  arrow(624, 145, 696, 145),
  card(708, 80, 200, 130, 26, ["Pays any", "order"], ACTION),
  text(940, 136, "$707", { size: 48, weight: 700, fill: C.redInk }),
  text(940, 176, "all six orders", { size: 24, fill: C.redInk }),
  `<path d="M40 268H1160" stroke="${C.line}" stroke-width="3"/>`,
  text(40, 326, "A form, then code", { size: 28, weight: 700, fill: C.ink }),
  card(40, 362, 250, 150, 26, ["One message", "from customer 9"], PLAIN),
  arrow(300, 437, 372, 437),
  card(384, 362, 230, 150, 26, ["Model", "fills in a form"], MODEL),
  arrow(624, 437, 696, 437),
  card(708, 362, 200, 150, 25, ["Theirs?", "30 days?", "Under $200?"], CODE),
  text(940, 428, "$155", { size: 48, weight: 700, fill: C.ink }),
  text(940, 468, "their own new lamp", { size: 24, fill: C.ink }),
]);
console.log("✓ 1 figure");
