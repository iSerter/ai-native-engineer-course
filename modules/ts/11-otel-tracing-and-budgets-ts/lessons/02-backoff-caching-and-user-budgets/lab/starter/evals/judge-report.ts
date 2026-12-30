/** Compares the judge with sentences that people have labelled. Run: npm run judge. With --live, it asks a real judge. */
import { routesFrom } from "../src/llm/routes.ts";
import { labels } from "./cases.ts";
import { judgeFrom, judgeRoute, savedJudge } from "./judge.ts";
import { testJudge } from "./trust.ts";

const live = process.argv.includes("--live"), routes = live ? routesFrom(process.env) : [];
if (live && routes.length === 0) throw new Error("--live needs a key or a local model in .env");
const route = live ? judgeRoute(routes, process.env) : null, judge = route ? judgeFrom(route) : savedJudge();
console.log(`The judge: ${route?.model ?? "claude-haiku-5-5, saved votes"}\n\n${"".padEnd(34)}bad ones stopped   good ones stopped`);
const disagree = [];
for (const [set, label] of [["first", "the first 40"], ["later", "20 more"], ["random", "40 random ones from real briefs"]] as const) {
  const trust = await testJudge(labels.filter((one) => one.set === set), judge);
  disagree.push(...trust.disagree);
  console.log(`${label.padEnd(34)}${`${trust.bad.stopped} of ${trust.bad.all}`.padEnd(19)}${trust.good.stopped} of ${trust.good.all}`);
}
console.log("\nHere the judge and the people disagree:");
for (const { document, sentence, words, right } of disagree) console.log(`\n  ${sentence} [${document}]\n  ${right === "yes" ? `The judge stopped it because of "${words}"` : "The judge let it through"}`);
