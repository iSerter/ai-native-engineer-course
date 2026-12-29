#!/usr/bin/env node
/** Draws this lesson's figure from the saved replies. Run: node figures/build.mjs */
import { C, box, figures, text } from "../../../../../../packages/figures/figure.mjs";
import { cases, is_right } from "../data/count.mjs";

const save = figures(import.meta.dirname);
const right = is_right("small");
const five = new Set(cases.slice(0, 5));
const rows = ["damaged", "late", "wrong_item", "changed_mind", "unclear"].map((reason, row) => {
  const list = cases.filter((one) => one.right_answer === reason).sort((a, b) => five.has(b) - five.has(a) || right(b) - right(a));
  const y = 112 + row * 72;
  return [
    text(30, y + 9, reason, { size: 26, weight: 600, fill: C.ink }),
    list.map((one, i) => {
      const x = 262 + i * 34;
      return right(one)
        ? `<circle cx="${x}" cy="${y}" r="12" fill="${C.blue}"/>`
        : `<path d="M${x - 9} ${y - 9}L${x + 9} ${y + 9}M${x + 9} ${y - 9}L${x - 9} ${y + 9}" stroke="${C.red}" stroke-width="5" stroke-linecap="round"/>`;
    }),
    text(1170, y + 9, `${list.filter(right).length} of ${list.length}`, { size: 26, weight: 600, fill: list.filter(right).length * 2 < list.length ? C.redInk : C.ink, anchor: "end" }),
  ];
});
save("five-of-eighty.svg", 1200, 450, "One mark for each of the 80 messages, in five rows by the right answer. A dot is right and a cross is wrong. The first five messages are all in the first row.", [
  box(241, 86, 176, 52, { r: 26, stroke: C.ink, fill: "none", width: 3 }),
  text(330, 66, "The first five", { size: 24, weight: 600, fill: C.ink, anchor: "middle" }),
  text(1170, 66, "Small model", { size: 24, fill: C.text, anchor: "end" }),
  rows,
]);
console.log("✓ 1 figure");
