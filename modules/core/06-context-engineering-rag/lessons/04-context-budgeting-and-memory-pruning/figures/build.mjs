#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { C, box, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const scale = 1160 / 2420; // pixels for one token, the same in both bars
const amber = { stroke: C.amber, fill: C.amberSoft };
const gray = { stroke: C.line, fill: C.panel }, blue = { stroke: C.blue, fill: C.blueSoft }, teal = { stroke: C.teal, fill: C.tealSoft };

/** One bar: [tokens, colours, label] for each part. */
const bar = (y, parts) => {
  let x = 20;
  return parts.map(([tokens, colours, label]) => {
    const w = tokens * scale, at = x;
    x += w;
    return [
      box(at, y, w, 110, { r: 8, ...colours }),
      label && text(at + w / 2, y + 50, label, { size: 23, weight: 600, fill: C.ink, anchor: "middle" }),
      label && text(at + w / 2, y + 82, tokens.toLocaleString("en-US"), { size: 23, fill: C.text, anchor: "middle" }),
    ].filter(Boolean);
  });
};

save("budget.svg", 1200, 420, "Two bars at the same scale. Everything we had is 2,420 tokens, mostly tool results and search results. What we send is 538 tokens.", [
  text(20, 40, "Everything we had: 2,420 tokens", { size: 27, weight: 700, fill: C.ink }),
  bar(62, [[62, gray], [1014, amber, "Tools"], [192, gray, "Chat"], [1152, teal, "Searches"]]),
  text(20, 252, "What we send: 538 tokens", { size: 27, weight: 700, fill: C.ink }),
  bar(274, [[49, gray], [67, blue], [192, gray, "Chat"], [217, teal, "Texts"], [13, gray]]),
  text(300, 324, "The thin parts are the instructions, the facts", { size: 23, fill: C.text }),
  text(300, 354, "(blue) and the question.", { size: 23, fill: C.text }),
]);
console.log("✓ 1 figure");
