#!/usr/bin/env node
/** Draws this lesson's figure from the recorded steps. Run: node figures/build.mjs */
import { C, box, figures, text } from "../../../../../../packages/figures/figure.mjs";
import { requests, to_spans } from "../data/trace.mjs";

const save = figures(import.meta.dirname);
const spans = to_spans(requests.find((one) => one.version === "before" && one.customer === 31 && one.run === 1));
const X = 300, W = 860, scale = W / spans[0].duration_ms;
const rows = spans.map((span, i) => {
  const y = 34 + i * 46 + (i ? 14 : 0), chat = span.name.startsWith("chat"), x = X + span.start_ms * scale, width = Math.max(8, span.duration_ms * scale);
  const label = chat ? "chat" : span.name.replace(" support", "").replace("execute_tool ", "");
  return [
    text(i ? 70 : 30, y + 24, label, { size: 23, mono: true, weight: i ? 400 : 700, fill: chat ? C.violetInk : i ? C.blueInk : C.ink }),
    box(x, y, width, 32, { r: Math.min(8, width / 2), width: 3, dash: chat, stroke: chat ? C.violet : i ? C.blue : C.ink, fill: chat ? C.violetSoft : i ? C.blue : C.panel }),
    i ? [] : text(X + W / 2, y + 24, "9.2 seconds", { size: 23, weight: 700, fill: C.ink, anchor: "middle" }),
  ];
});
save("trace.svg", 1200, 530, "One request as a trace: a span for the whole request, and inside it five model calls and four tool calls, one after another", [rows]);
console.log("✓ 1 figure");
