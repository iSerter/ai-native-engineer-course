/** Plays back 20 real runs in which one part had failed. Run: npm run gaps */
import { readFileSync } from "node:fs";

type Run = { writer: string; question: string; rounds: { report: string; goes_too_far: { statement: string }[] }[] };
const { runs } = JSON.parse(readFileSync(new URL("../replies/gaps.json", import.meta.url), "utf8")) as { runs: Run[] };
const RETURNS = /return/i;

console.log('The part about returned lamps has failed. In truth, 22 lamps came back in November.');
for (const writer of ["told nothing", "asked less"]) {
  const mine = runs.filter((run) => run.writer === writer), last = mine.map((run) => run.rounds.at(-1)!.report);
  const claims = last.flatMap((report) => report.split(/(?<=[.!?])\s+/).filter((sentence) => RETURNS.test(sentence)));
  const objections = mine.flatMap((run) => run.rounds.flatMap((round) => round.goes_too_far)).filter((one) => RETURNS.test(one.statement));
  console.log(`\nThe writer was ${writer}, for example: "${mine[0]!.question}"`);
  console.log(`  ${last.filter((report) => RETURNS.test(report)).length} of ${mine.length} reports say something about returns, and the critic objected ${objections.length} times`);
  for (const claim of claims) console.log(`    ${claim}`);
}
