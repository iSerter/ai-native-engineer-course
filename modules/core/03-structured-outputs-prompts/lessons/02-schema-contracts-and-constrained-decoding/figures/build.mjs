#!/usr/bin/env node
/** Draws this lesson's figures. Run: node figures/build.mjs */
import { C, box, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);

// Made-up scores, the same as in data/decoder.mjs
const words = [["cancel_refund", 55], ["damaged", 21], ["unclear", 16], ["changed_mind", 5], ["late", 2], ["wrong_item", 1]];
save("one-step.svg", 1200, 560, "The best word, cancel_refund, is crossed out because it is not in the schema. The highest score left is damaged. The scores are made up.", [
  text(40, 56, '{"reason": "', { size: 26, weight: 600, fill: C.ink, mono: true }),
  text(236, 56, "and the next word is…", { size: 24 }),
  text(1160, 56, "Made-up scores", { size: 21, anchor: "end" }),
  words.map(([word, score], i) => {
    const y = 88 + i * 74;
    const [out, chosen] = [i === 0, i === 1];
    const ink = out ? C.redInk : C.ink;
    return [
      text(40, y + 36, word, { size: 25, weight: chosen ? 700 : 500, fill: ink, mono: true }),
      box(290, y + 4, Math.max(14, score * 9), 48, { r: 12, stroke: out ? C.red : C.violet, fill: out ? C.redSoft : C.violetSoft, dash: !out }),
      out ? `<path d="M276 ${y + 28}H${304 + score * 9}" stroke="${C.red}" stroke-width="4" stroke-linecap="round"/>` : "",
      text(316 + Math.max(14, score * 9), y + 36, `${score}%`, { size: 23, fill: ink }),
      out ? text(890, y + 36, "Not in the schema", { size: 23, weight: 600, fill: C.redInk }) : "",
      chosen ? text(890, y + 36, "Highest score left", { size: 23, weight: 600, fill: C.violetInk }) : "",
    ];
  }),
]);

const kinds = [[47, C.teal, C.tealSoft], [30, C.red, C.redSoft], [2, C.line, C.panel], [1, C.line, C.panel]];
const cells = kinds.flatMap(([n, stroke, fill]) => Array.from({ length: n }, () => ({ stroke, fill })));
save("eighty.svg", 1200, 400, "Of 80 replies, 47 are right, 30 pass every check with the wrong reason, and 3 are stopped.", [
  cells.map((style, i) => box(40 + (i % 20) * 56.4, 32 + Math.floor(i / 20) * 58, 46, 46, { r: 10, ...style })),
  [[40, "47", "right", C.tealInk], [340, "30", "wrong, and pass every check", C.redInk], [860, "3", "stopped by the checks", C.ink]].map(([x, n, words2, fill]) => [
    text(x, 340, n, { size: 56, weight: 700, fill }),
    text(x + (n.length === 2 ? 78 : 44), 338, words2, { size: 24, fill: C.ink }),
  ]),
]);
console.log("✓ 2 figures");
