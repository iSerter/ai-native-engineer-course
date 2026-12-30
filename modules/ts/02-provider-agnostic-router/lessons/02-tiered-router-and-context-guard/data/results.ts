#!/usr/bin/env node
/** Makes the tables of the tutorial from the saved replies. Run: node data/results.ts (no key and no model needed) */
import { readFileSync } from "node:fs";
import { fit, tokens } from "../lab/solution/src/budget.ts";
import { goodEnough, holds } from "../lab/solution/src/rules.ts";

const read = (name: string) => JSON.parse(readFileSync(new URL(name, import.meta.url), "utf8"));
const { documents } = read("documents.json"), cut = read("cut-list.json"), trial = read("trial.json");

console.log(`"${cut.question}" (the answer is in D9, ${cut.model})`);
for (const count of [12, 7]) {
  const runs = cut.runs.filter((run: any) => run.documents === count);
  console.log(`  ${count} documents in the prompt: ${runs.filter((run: any) => run.reply.points.some((point: any) => point.document === "D9" && holds(point, documents))).length} of ${runs.length} replies find the rule`);
}

console.log("\nEstimates and real counts");
for (const { name, text, tokens: real } of read("tokens.json").texts)
  console.log(`  ${name.padEnd(18)} real ${String(real).padStart(5)}   4 characters a token ${String(Math.ceil(text.length / 4)).padStart(4)}   1.5 bytes a token ${String(tokens(text)).padStart(5)}`);

console.log("\n24 questions: does the reply point to the right document, or say that there is none?");
for (const model of new Set<string>(trial.runs.map((run: any) => run.model))) {
  const runs = trial.runs.filter((run: any) => run.model === model);
  const right = runs.filter(({ question, reply }: any) => {
    const wanted: string[] = trial.answers[question], found = reply.points.filter((point: any) => holds(point, documents)).map((point: any) => point.document);
    return wanted.length ? found.some((id: string) => wanted.includes(id)) : found.length === 0;
  });
  console.log(`  ${model}: right ${right.length} of ${runs.length}, sent to a larger model ${runs.filter((run: any) => !goodEnough(run.reply, documents)).length}, nothing found ${runs.filter((run: any) => run.reply.points.length === 0).length}`);
}

const { read: seen, notRead, tokensIn } = fit(cut.question, documents, 2_450);
console.log(`\nWith a window of 2,450 tokens: ${seen.length} documents read, planned ${tokensIn} tokens. Not read: ${notRead.map((one) => one.title).join("; ")}`);
console.log(`The longest reply in the trial has ${trial.longest_reply_tokens} tokens, counted by Claude Haiku 5.5.`);
