#!/usr/bin/env node
/** Draws this lesson's figures. Run: node figures/build.mjs */
import { C, arrow, box, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const curve = (x1, y1, x2, y2) =>
  `<path d="M${x1} ${y1}C${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}" fill="none" stroke="${C.ink}" stroke-width="3" stroke-linecap="round"/>`;

const providers = [
  ["Anthropic adapter", "Claude Sonnet 5"],
  ["OpenAI adapter", "GPT-6 Sol"],
  ["Ollama adapter", "A model on\nyour laptop"],
];
save("one-socket.svg", 1200, 500, "The refund service knows one function of its own. Three adapters behind it know the providers.", [
  box(41.5, 175, 230, 150, { stroke: C.blue }),
  text(156, 242, "Refund service", { size: 25, weight: 650, fill: C.ink, anchor: "middle" }),
  text(156, 278, "Knows no provider", { size: 20, anchor: "middle" }),
  arrow(284, 250, 338, 250),
  box(355, 195, 170, 110, { stroke: C.blue, fill: C.blueSoft, width: 5 }),
  text(440, 258, "call_model", { size: 23, weight: 600, fill: C.blueInk, anchor: "middle", mono: true }),
  providers.map(([adapter, model], i) => {
    const y = 60 + i * 140;
    return [
      curve(529, 250, 580, y + 50),
      box(581.5, y, 250, 100, { stroke: C.blue }),
      text(706, y + 58, adapter, { size: 23, weight: 600, fill: C.ink, anchor: "middle" }),
      arrow(846, y + 50, 896, y + 50),
      box(911.5, y, 260, 100, { stroke: C.violet, fill: C.violetSoft, dash: true, r: 50 }),
      model.split("\n").map((line, n, all) => text(1041, y + 58 - (all.length - 1) * 14 + n * 28, line, { size: 21, weight: 600, fill: C.violetInk, anchor: "middle" })),
    ];
  }),
  text(706, 480, "Field names, errors and keys stay in here", { size: 21, anchor: "middle" }),
]);
console.log("✓ 1 figure");
