#!/usr/bin/env node
/** Draws this lesson's figures. Run: node figures/build.mjs */
import { C, arrow, box, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const model = { fill: C.violetSoft, stroke: C.violet, dash: true, r: 60 };

save("two-tiers.svg", 1200, 520, "The small model reads every message. Replies that would pay money, or fail a check, go to the large model.", [
  box(41.5, 60, 230, 130, model),
  text(156, 118, "Small model", { size: 24, weight: 650, fill: C.ink, anchor: "middle" }),
  text(156, 152, "Reads every message", { size: 20, anchor: "middle" }),
  arrow(286, 125, 346, 125),
  box(361.5, 60, 340, 130, { stroke: C.blue }),
  text(531, 118, "What would a mistake cost?", { size: 23, weight: 650, fill: C.ink, anchor: "middle" }),
  text(531, 152, "Code looks at the reply", { size: 20, anchor: "middle" }),
  arrow(716, 125, 776, 125),
  box(791.5, 60, 367, 130, { stroke: C.line, fill: C.panel }),
  text(975, 118, "Little: keep the reply", { size: 23, weight: 650, fill: C.ink, anchor: "middle" }),
  text(975, 152, "A person handles the ticket", { size: 20, anchor: "middle" }),
  arrow(531, 206, 531, 310),
  text(552, 252, "Money: it says damaged,", { size: 21, weight: 500, fill: C.amberInk }),
  text(552, 280, "or a check failed", { size: 21, weight: 500, fill: C.amberInk }),
  box(416.5, 326, 230, 130, model),
  text(531, 384, "Large model", { size: 24, weight: 650, fill: C.ink, anchor: "middle" }),
  text(531, 418, "Reads it again", { size: 20, anchor: "middle" }),
  arrow(662, 391, 776, 391),
  box(791.5, 326, 367, 130, { stroke: C.amber, fill: C.amberSoft }),
  text(975, 384, "Refund, if it agrees", { size: 23, weight: 650, fill: C.ink, anchor: "middle" }),
  text(975, 418, "Otherwise, a person", { size: 20, anchor: "middle" }),
]);
console.log("✓ 1 figure");
