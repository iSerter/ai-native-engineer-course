#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { C, box, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const assistants = ["Website", "Phone app", "Desk"];
const systems = ["Orders", "Refunds", "Deliveries", "Stock"];
const line = (x1, y1, x2, y2) => `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="${C.ink}" stroke-width="2.5" stroke-linecap="round"/>`;
const label = (x, y, s) => text(x, y, s, { size: 23, weight: 600, fill: C.ink, anchor: "middle" });
const ay = (i) => 118 + i * 118;
const sy = (i) => 92 + i * 92;
const left = (x) => assistants.map((s, i) => [box(x, ay(i), 146, 64, { r: 16, fill: C.panel }), label(x + 73, ay(i) + 40, s)]);
const right = (x, colours) => systems.map((s, i) => [box(x, sy(i), 146, 60, { r: 16, ...colours }), label(x + 73, sy(i) + 38, s)]);

save("twelve-to-seven.svg", 1200, 480, "Twelve separate connections between three assistants and four systems become seven pieces that all speak MCP.", [
  text(30, 50, "Without MCP: 12 connections", { size: 25, weight: 600, fill: C.ink }),
  assistants.map((_, a) => systems.map((_, s) => line(182, ay(a) + 32, 378, sy(s) + 30))),
  left(30),
  right(384, { stroke: C.blue, fill: C.blueSoft }),
  text(640, 50, "With MCP: 3 assistants + 4 servers", { size: 25, weight: 600, fill: C.ink }),
  assistants.map((_, a) => line(792, ay(a) + 32, 878, ay(a) + 32)),
  systems.map((_, s) => line(938, sy(s) + 30, 1018, sy(s) + 30)),
  box(884, 92, 50, 336, { r: 16, stroke: C.ink }),
  `<g transform="rotate(-90 909 260)">${label(909, 268, "MCP")}</g>`,
  left(640),
  right(1024, { stroke: C.amber, fill: C.amberSoft }), // amber: MCP servers
]);
console.log("✓ 1 figure");
