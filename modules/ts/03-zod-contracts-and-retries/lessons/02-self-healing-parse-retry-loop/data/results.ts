#!/usr/bin/env node
/** Makes the numbers of the tutorial from the saved replies. Run `npm install` in lab/solution first, then: node data/results.ts (no key and no model needed) */
import { readFileSync } from "node:fs";
import { finishedPoints } from "../lab/solution/src/partial.ts";
import { wordsIn } from "../lab/solution/src/contract.ts";
import { problemsIn } from "../lab/solution/src/rules.ts";

const { answers, documents, runs, streams } = JSON.parse(readFileSync(new URL("trial.json", import.meta.url), "utf8"));
const good = ({ reply }: any) => problemsIn(reply, documents).length === 0;
const right = ({ question, reply }: any) => (answers[question].length ? reply.points.some((point: any) => answers[question].includes(point.document)) : reply.points.length === 0);
for (const way of new Set(runs.map((run: any) => run.way))) {
  const list = runs.filter((run: any) => run.way === way);
  console.log(`${way}: ${list.filter(good).length} of ${list.length} fit the contract, ${list.filter(right).length} name the right document (or find nothing when there is nothing)`);
}
const long = runs.filter((run: any) => run.way === "first attempt" && run.reply.points.some((point: any) => wordsIn(point.claim).length > 12));
console.log(`first attempts with a claim that is too long: ${long.length}`);
const lost = runs.filter((run: any) => run.way === "small model, problem named" && !good(run));
console.log(`still broken: ${lost.length}, with ${lost.map(({ reply }: any) => `${finishedPoints(JSON.stringify(reply), documents).length} of ${reply.points.length}`).join(" and ")} points that hold`);

const median = (list: number[]) => list.sort((a, b) => a - b)[Math.floor(list.length / 2)];
/** When the first point is there that passes every check. Undefined if none does. */
const firstPoint = ({ parts }: any): number | undefined => {
  let text = "";
  return parts.find(([, piece]: [number, string]) => finishedPoints((text += piece), documents).length > 0)?.[0];
};
const first = streams.map(firstPoint).filter((ms: any) => ms !== undefined);
console.log(`${streams.length} streams, ${first.length} with a point that passes, median ${median(first)} ms. The whole reply: median ${median(streams.map(({ parts }: any) => parts.at(-1)[0]))} ms`);
