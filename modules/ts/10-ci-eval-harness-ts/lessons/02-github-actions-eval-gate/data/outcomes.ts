/**
 * Sends all recorded replies through the lab's harness again, and compares the result with the runs that the lab has saved.
 * Run: cd lab/solution && npm install && node ../../data/outcomes.ts (needs no model)
 *
 * replies.json: what Claude Haiku 5.5 replied through Claude Code on 30 December 2026, 12 runs with the old prompt and 6 with the new one.
 * votes.json: what the judge (three votes from the same model) said about each sentence that it had to read.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cases } from "../lab/solution/evals/cases.ts";
import type { Version } from "../lab/solution/evals/compare.ts";
import type { Sentence, Vote } from "../lab/solution/evals/judge.ts";
import { evaluate, replay, type Outcome } from "../lab/solution/evals/run.ts";

const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const replies: { [version: string]: { [id: string]: unknown[][] } } = read("replies.json").versions, votes = new Map<string, Vote[]>();
const key = ({ question, document, sentence }: Sentence) => JSON.stringify([question, document, sentence]);
for (const one of read("votes.json").sentences as (Sentence & { votes: Vote[] })[]) votes.set(key(one), one.votes);
const saved = (name: string): Outcome[][] => (read(`../lab/solution/evals/saved/${name}-runs.json`) as Version).runs;

for (const [name, expected] of [["old", [...saved("old"), ...saved("old-again")]], ["new", saved("new")]] as const) {
  const runs: Outcome[][] = [];
  for (let at = 0; at < expected.length; at++) runs.push(await Promise.all(cases.map((one) => evaluate(one, replay(replies[name]![one.id]![at]!), async (sentence) => votes.get(key(sentence))!))));
  assert.deepEqual(runs, expected);
  console.log(`${name}: the same as in the lab. Good briefs of 30 in each run: ${runs.map((run) => run.filter((one) => one.by === null).length).join(", ")}`);
}
console.log(`The new line:\n  ${read("replies.json").new_line}`);
