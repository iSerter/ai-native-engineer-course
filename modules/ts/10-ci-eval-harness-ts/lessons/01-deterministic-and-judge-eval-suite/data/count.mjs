#!/usr/bin/env node
/** Counts how often each judge was wrong. Run: node data/count.mjs (instant, needs no model). judges.json has every answer. */
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (path) => JSON.parse(readFileSync(join(import.meta.dirname, path), "utf8"));
const { judges } = read("judges.json"), { labels } = read("../lab/solution/evals/labels.json");
const plain = (text) => ` ${(text.toLowerCase().match(/[\p{L}\p{N}]+(?:[.,'][\p{L}\p{N}]+)*/gu) ?? []).join(" ")} `;
const says_no = (at) => ([answer, words]) => answer === "no" && plain(words).trim() !== "" && plain(labels[at].sentence).includes(plain(words));

function show(name, votes) { // votes[at] is the list of votes for one sentence
  const count = (sets, right) => {
    const mine = labels.map((label, at) => ({ ...label, at })).filter((one) => sets.includes(one.set) && one.right === right);
    return `${mine.filter(({ at }) => votes[at].every(says_no(at))).length} of ${mine.length}`.padEnd(10);
  };
  console.log(`${name.padEnd(36)} ${count(["first", "later"], "no")} ${count(["first", "later"], "yes")}  ${count(["random"], "no")} ${count(["random"], "yes")}`);
}
console.log(`${"".padEnd(36)} 60 prepared sentences  40 random ones\n${"stopped:".padEnd(36)} bad        good        bad        good`);
for (const { name, runs } of judges) {
  runs.forEach((run, at) => show(runs.length > 1 ? `${name}, vote ${at + 1}` : name, run.map((vote) => [vote])));
  if (runs.length > 1) show(`${name}, all ${runs.length} votes`, labels.map((_, at) => runs.map((run) => run[at])));
}
console.log("\nCost of 100 votes, through Claude Code:");
for (const { name, model, cost_usd, runs } of judges) console.log(`  ${name.padEnd(34)} ${model.padEnd(18)} $${(cost_usd / runs.length).toFixed(3)}`);
