import { readFileSync } from "node:fs";
import { setTimeout } from "node:timers/promises";
import { finishedPoints } from "./partial.ts";

/** Plays a real reply again, piece by piece, as it arrived. Run: npm run stream */
const { question, documents, parts } = JSON.parse(readFileSync(new URL("../replies/stream.json", import.meta.url), "utf8")) as { question: string; documents: any[]; parts: [ms: number, text: string][] };
const seconds = (ms: number) => `${(ms / 1000).toFixed(2)} s`;

console.log(question);
let text = "", shown = 0, now = 0;
for (const [ms, piece] of parts) {
  await setTimeout(ms - now);
  now = ms;
  text += piece;
  const points = finishedPoints(text, documents);
  for (const point of points.slice(shown)) console.log(`${seconds(ms)}  ${point.claim} [${point.document}]`);
  shown = points.length;
}
console.log(`${seconds(now)}  the reply is complete`);
