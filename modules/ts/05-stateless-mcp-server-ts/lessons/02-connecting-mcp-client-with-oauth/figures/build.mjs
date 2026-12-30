#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { arrow, box, C, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const server = (y, name, soft, stroke, ink) => [box(720, y, 220, 110, { stroke, fill: soft }), text(830, y + 64, name, { size: 27, weight: 700, anchor: "middle", fill: ink })];
save("one-door.svg", 1200, 380, "A token for the tracker opens the tracker, and not Atlas", [
  box(20, 90, 400, 200, { stroke: C.ink, fill: "#FFFFFF" }),
  text(48, 136, "Daily Digest's token", { size: 25, weight: 700, fill: C.ink }),
  text(48, 182, "sub    mia", { size: 23, mono: true, fill: C.ink }),
  text(48, 220, "aud    tracker", { size: 23, mono: true, weight: 700, fill: C.blueInk }),
  text(48, 258, "scope  tasks:read", { size: 23, mono: true, fill: C.ink }),
  arrow(440, 160, 700, 90),
  arrow(440, 220, 700, 290, C.red),
  server(35, "Tracker", C.blueSoft, C.blue, C.blueInk),
  server(235, "Atlas", C.redSoft, C.red, C.redInk),
  text(965, 98, "Welcome", { size: 25, weight: 600, fill: C.ink }),
  text(965, 284, "Not made for", { size: 25, weight: 600, fill: C.redInk }),
  text(965, 316, "this server", { size: 25, weight: 600, fill: C.redInk }),
]);
console.log("✓ 1 figure");
