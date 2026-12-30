/**
 * Asks every question of the golden set, and checks the briefs. Run: npm run evals
 * With --live, it asks real models, and that costs money. --runs=6 asks each question six times, and --save=file.json keeps the result for the gate. Then the gate looks for missing results.
 */
import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { modelFrom } from "../src/models.ts";
import { routesFrom } from "../src/llm/routes.ts";
import { cases } from "./cases.ts";
import type { Version } from "./compare.ts";
import { judgeFrom, judgeRoute, savedJudge } from "./judge.ts";
import { evaluate, inTurns, patiently, replay, savedReplies, type Outcome } from "./run.ts";

const { live, runs: wanted, save } = parseArgs({ options: { live: { type: "boolean", default: false }, runs: { type: "string", default: "1" }, save: { type: "string" } } }).values;
const routes = live ? routesFrom(process.env) : [];
if (live && routes.length === 0) throw new Error("--live needs a key or a local model in .env");
const saved = savedReplies(), RUNS = live ? Number(wanted) : 3, model = live ? routes[0]!.model : saved.model;
const judgedBy = live ? judgeRoute(routes, process.env) : null, judge = judgedBy ? judgeFrom(judgedBy) : savedJudge();
const runs: Outcome[][] = [];
// If a whole run has no result, the provider is down, and the next run won't be better.
for (let run = 0; run < RUNS && !runs.at(-1)?.every((one) => one.by === "nobody"); run++) runs.push(await inTurns(cases, (one) => patiently(() => evaluate(one, live ? modelFrom(routes) : replay(saved.cases.find(({ id }) => id === one.id)!.runs[run]!), judge))));
if (save) writeFileSync(save, JSON.stringify({ model, judge: judgedBy?.model ?? saved.model, runs } satisfies Version));

console.log(`${model}${live ? "" : ", saved replies"}: ${cases.length} questions, ${RUNS === 1 ? "once" : `${RUNS} times`}${judgedBy ? `. The judge: ${judgedBy.model}` : ""}\n`);
for (const [label, by] of [["good", null], ["stopped by code", "code"], ["stopped by the judge", "judge"], ["not judged", "nobody"]] as const) console.log(`${label.padEnd(22)}${runs.map((run) => String(run.filter((one) => one.by === by).length).padStart(4)).join("")}`);
for (const { id, question } of cases) {
  const bad = runs.map((run) => run.find((one) => one.id === id)!).filter((one) => one.by !== null);
  if (bad.length === 0) continue;
  console.log(`\n${bad.length} of ${RUNS}  ${question}`);
  for (const problem of new Set(bad.flatMap((one) => one.problems))) console.log(`        ${problem}`);
}
if (!save && runs.flat().some((one) => one.by === "nobody")) process.exitCode = 1; // the numbers above are not complete
