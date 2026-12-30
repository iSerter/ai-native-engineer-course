#!/usr/bin/env node
/** Makes the table of the tutorial from the saved replies. Run `npm install` in lab/solution first, then: node data/results.ts (no key and no model needed) */
import { readFileSync } from "node:fs";
import { MAX_MISSING, MAX_POINTS, readReply } from "../lab/solution/src/contract.ts";

const { answers, runs } = JSON.parse(readFileSync(new URL("trial.json", import.meta.url), "utf8"));
for (const rules of ["left out", "in words"]) {
  const list = runs.filter((run: any) => run.rules === rules), count = (test: (run: any) => boolean) => `${list.filter(test).length} of ${list.length}`;
  console.log(`Rules ${rules}`);
  console.log(`  more than ${MAX_POINTS} points:         ${count(({ reply }) => reply.points.length > MAX_POINTS)}`);
  console.log(`  more than ${MAX_MISSING} missing items:  ${count(({ reply }) => reply.missing.length > MAX_MISSING)}`);
  console.log(`  break the contract:         ${count(({ reply }) => readReply(reply) === null)}`);
  console.log(`  name the right document, or find nothing when there is nothing: ${count(({ question, reply }) => (answers[question].length ? reply.points.some((point: any) => answers[question].includes(point.document)) : reply.points.length === 0))}`);
}
