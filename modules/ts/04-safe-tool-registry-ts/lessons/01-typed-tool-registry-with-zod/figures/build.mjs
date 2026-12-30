#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { arrow, box, C, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const question = (x, y, w, title) => [
  box(x, y, w, 74, { stroke: x < 800 ? C.blue : C.amber, fill: "#FFFFFF" }),
  text(x + w / 2, y + 46, title, { size: 23, weight: 600, anchor: "middle", fill: C.ink }),
];
save("three-questions.svg", 1200, 430, "Three questions for every tool call", [
  box(20, 120, 190, 110, { stroke: C.violet, fill: C.violetSoft, dash: true }),
  text(115, 184, "Model", { size: 29, weight: 700, anchor: "middle", fill: C.violetInk }),
  box(320, 30, 390, 290, { stroke: C.blue, fill: C.blueSoft }),
  text(515, 82, "Registry", { size: 29, weight: 700, anchor: "middle", fill: C.blueInk }),
  question(350, 112, 330, "Do we have this tool?"),
  question(350, 206, 330, "Are the arguments right?"),
  arrow(222, 175, 308, 175),
  text(265, 154, "call", { size: 23, anchor: "middle", fill: C.ink }),
  arrow(722, 175, 808, 175),
  text(765, 154, "session", { size: 23, anchor: "middle", fill: C.ink }),
  box(820, 30, 360, 290, { stroke: C.amber, fill: C.amberSoft }),
  text(1000, 82, "Tool", { size: 29, weight: 700, anchor: "middle", fill: C.amberInk }),
  question(850, 159, 300, "May this person do it?"),
  `<path d="M1000 332V366H115V242M515 332V366M105 254L115 242L125 254" fill="none" stroke="${C.ink}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
  text(315, 404, "an answer to every call", { size: 23, anchor: "middle", fill: C.ink }),
]);
console.log("✓ 1 figure");
