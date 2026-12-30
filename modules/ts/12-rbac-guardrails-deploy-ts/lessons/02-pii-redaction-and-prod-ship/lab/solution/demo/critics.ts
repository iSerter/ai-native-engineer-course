/** Plays back 30 real runs with two critics. Run: npm run critics */
import { readFileSync } from "node:fs";

type Round = { report: string; check?: string[]; critic?: { good_enough?: boolean; problems?: string[]; goes_too_far?: { statement: string; why: string }[] } };
type Run = { critic: "open" | "narrow"; question: string; rounds: Round[] };
const { runs } = JSON.parse(readFileSync(new URL("../replies/critics.json", import.meta.url), "utf8")) as { runs: Run[] };
const ASKED = { open: "Is it good enough to send?", narrow: "Which statements say more than the documents?" };
const content = ({ critic }: Round) => critic !== undefined && (critic.good_enough ?? critic.goes_too_far?.length === 0);

for (const kind of ["open", "narrow"] as const) {
  const mine = runs.filter((run) => run.critic === kind), done = mine.filter((run) => content(run.rounds.at(-1)!));
  console.log(`\n${ASKED[kind]}`);
  for (const [label, from, to] of [["1 round", 1, 1], ["2 or 3 rounds", 2, 3], ["4 to 8 rounds", 4, 8]] as const) console.log(`  ${label.padEnd(20)} ${done.filter((run) => run.rounds.length >= from && run.rounds.length <= to).length}`);
  console.log(`  ${"stopped after 8".padEnd(20)} ${mine.length - done.length}`);
}

const longest = runs.find((run) => !content(run.rounds.at(-1)!))!;
console.log(`\nThe run that never ended: "${longest.question}"`);
for (const [index, { report, check, critic }] of longest.rounds.entries()) {
  const said = check?.join(", ") ?? critic?.problems?.find((one) => one.includes("23%")) ?? `${critic?.problems?.length} other problems`;
  console.log(`\n${index + 1}. ${report.slice(0, 110)}...\n   ${check ? "code:  " : "critic:"} ${said}`);
}
