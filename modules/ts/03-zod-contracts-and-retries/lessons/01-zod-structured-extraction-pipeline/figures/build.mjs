#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { arrow, box, C, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const use = (y, title, line) => [
  box(470, y, 400, 110, { stroke: C.blue, fill: C.blueSoft }),
  text(670, y + 48, title, { size: 27, weight: 700, anchor: "middle", fill: C.blueInk }),
  text(670, y + 84, line, { size: 23, anchor: "middle", fill: C.ink }),
];
save("one-contract.svg", 1200, 470, "One contract, three uses", [
  box(40, 165, 290, 140, { stroke: C.blue, fill: C.blueSoft }),
  text(185, 226, "Contract", { size: 30, weight: 700, anchor: "middle", fill: C.blueInk }),
  text(185, 268, "written once, in Zod", { size: 23, anchor: "middle", fill: C.ink }),
  arrow(342, 200, 458, 95),
  arrow(342, 235, 458, 235),
  arrow(342, 270, 458, 375),
  use(30, "Types", "for your editor"),
  use(180, "Schema", "tells the model"),
  use(330, "Check", "of every reply"),
  arrow(882, 235, 962, 235),
  box(976, 175, 190, 120, { stroke: C.violet, fill: C.violetSoft, dash: true }),
  text(1071, 244, "Model", { size: 27, weight: 700, anchor: "middle", fill: C.violetInk }),
  arrow(1071, 307, 882, 385),
  text(1010, 392, "its reply", { size: 23, fill: C.ink }),
]);
console.log("✓ 1 figure");
