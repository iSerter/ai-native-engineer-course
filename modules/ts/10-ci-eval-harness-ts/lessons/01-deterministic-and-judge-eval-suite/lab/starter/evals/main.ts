/** Asks every question of the golden set, and checks the briefs. Run: npm run evals. With --live, it asks real models, and that costs money. */
import { modelFrom } from "../src/models.ts";
import { routesFrom } from "../src/llm/routes.ts";
import { cases } from "./cases.ts";
import { judgeFrom, savedJudge } from "./judge.ts";
import { evaluate, inTurns, replay, savedReplies, type Outcome } from "./run.ts";

const live = process.argv.includes("--live"), routes = live ? routesFrom(process.env) : [];
if (live && routes.length === 0) throw new Error("--live needs a key or a local model in .env");
const saved = savedReplies(), judge = live ? judgeFrom(routes[0]!) : savedJudge(), RUNS = live ? 1 : 3;
const runs: Outcome[][] = [];
for (let run = 0; run < RUNS; run++) runs.push(await inTurns(cases, (one) => evaluate(one, live ? modelFrom(routes) : replay(saved.cases.find(({ id }) => id === one.id)!.runs[run]!), judge)));

console.log(`${live ? routes[0]!.model : `${saved.model}, saved replies`}: ${cases.length} questions, ${RUNS === 1 ? "once" : `${RUNS} times`}${live ? `. The judge: ${routes[0]!.model}` : ""}\n`);
for (const [label, by] of [["good", null], ["stopped by code", "code"], ["stopped by the judge", "judge"], ["not judged", "nobody"]] as const) console.log(`${label.padEnd(22)}${runs.map((run) => String(run.filter((one) => one.by === by).length).padStart(4)).join("")}`);
for (const { id, question } of cases) {
  const bad = runs.map((run) => run.find((one) => one.id === id)!).filter((one) => one.by !== null);
  if (bad.length === 0) continue;
  console.log(`\n${bad.length} of ${RUNS}  ${question}`);
  for (const problem of new Set(bad.flatMap((one) => one.problems))) console.log(`        ${problem}`);
}
if (runs.flat().some((one) => one.by === "nobody")) process.exitCode = 1; // the numbers above are not complete
