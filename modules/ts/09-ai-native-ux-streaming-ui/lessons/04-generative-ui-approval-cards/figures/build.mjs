#!/usr/bin/env node
/** Draws this lesson's figure. Run: node figures/build.mjs */
import { arrow, box, C, figures, text } from "../../../../../../packages/figures/figure.mjs";

const save = figures(import.meta.dirname);
const model = { stroke: C.violet, fill: C.violetSoft, dash: true }, code = { stroke: C.blue, fill: C.blueSoft };
const head = (x, y, words, fill = C.ink, anchor = "middle") => text(x, y, words, { size: 25, weight: 700, fill, anchor });
const line = (x, y, words, fill = C.ink, anchor = "middle") => text(x, y, words, { size: 23, fill, anchor });
save("card.svg", 1200, 470, "The model fills in data, code draws the card, and a yes counts only for the text on it", [
  box(20, 150, 230, 130, model), head(135, 205, "The model", C.violetInk), line(135, 245, "sends data"),
  arrow(258, 215, 312, 215),
  head(320, 40, "The card", C.ink, "start"),
  box(320, 60, 460, 310, { ...code, fill: "#fff" }),
  head(350, 110, "Mail to Omar", C.blueInk, "start"),
  box(350, 135, 400, 110, model), line(370, 180, "41 of 180 messages …", C.ink, "start"), line(370, 220, "22 lamps were returned …", C.ink, "start"),
  box(350, 275, 210, 66, code), head(455, 317, "Send to Omar", C.blueInk), box(575, 275, 175, 66, code), head(662, 317, "Don't send", C.blueInk),
  line(320, 410, "Code draws it. Only the text is from the model,", C.ink, "start"), line(320, 442, "and it is exactly what will be sent.", C.ink, "start"),
  arrow(790, 215, 952, 215), line(871, 160, "Mia: yes"), line(871, 192, "to this text"),
  box(960, 150, 220, 130, code), head(1070, 205, "Our code", C.blueInk), line(1070, 245, "sends this text"),
]);
console.log("✓ 1 figure");
