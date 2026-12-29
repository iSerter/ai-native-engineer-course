#!/usr/bin/env node
/** Draws this lesson's figure from one simulated burst. Run: node figures/build.mjs */
import { C, figures, text } from "../../../../../../packages/figures/figure.mjs";
import { burst, ways } from "../data/limits.mjs";

const save = figures(import.meta.dirname);
const X = 40, W = 1120, SECONDS = 10, bar = W / (SECONDS * 10), H = 130, MOST = 210;
const chart = (name, title, result, bottom, good) => {
  const { calls } = burst(ways[name], 1);
  const bins = Array.from({ length: SECONDS * 10 }, () => ({ ok: 0, refused: 0 }));
  for (const { at, ok } of calls) bins[Math.min(bins.length - 1, Math.floor(at / 100))][ok ? "ok" : "refused"]++;
  const h = (count) => (count / MOST) * H;
  return [
    text(X, bottom - H - 24, title, { size: 26, weight: 700, fill: C.ink }),
    text(X + W, bottom - H - 24, result, { size: 26, weight: 700, fill: good ? C.blueInk : C.redInk, anchor: "end" }),
    `<path d="M${X} ${bottom}H${X + W}" stroke="${C.line}" stroke-width="3"/>`,
    bins.map(({ ok, refused }, i) => [
      ok ? `<rect x="${(X + i * bar + 1).toFixed(1)}" y="${(bottom - h(ok)).toFixed(1)}" width="${(bar - 2).toFixed(1)}" height="${h(ok).toFixed(1)}" fill="${C.blue}"/>` : [],
      refused ? `<rect x="${(X + i * bar + 1).toFixed(1)}" y="${(bottom - h(ok) - h(refused)).toFixed(1)}" width="${(bar - 2).toFixed(1)}" height="${h(refused).toFixed(1)}" fill="${C.red}"/>` : [],
    ]),
  ];
};
save("burst.svg", 1200, 510, "Calls over ten seconds. Everyone waits one second: a few tall towers, mostly refused. With a random part: a low, wide spread.", [
  chart("everyone waits 1 s", "Everyone waits 1 second", "121 without an answer", 206, false),
  chart("1 s, plus a random part", "1 second, plus a random part", "everyone has an answer", 420, true),
  [0, 2, 4, 6, 8].map((second) => text(X + second * 10 * bar, 450, `${second} s`, { size: 21 })),
  `<rect x="${X}" y="472" width="22" height="22" fill="${C.blue}"/>`, text(X + 34, 491, "answered", { size: 23 }),
  `<rect x="${X + 190}" y="472" width="22" height="22" fill="${C.red}"/>`, text(X + 224, 491, "refused", { size: 23 }),
  text(X + W, 491, "Simulation, 400 messages at once", { size: 22, anchor: "end" }),
]);
console.log("✓ 1 figure");
