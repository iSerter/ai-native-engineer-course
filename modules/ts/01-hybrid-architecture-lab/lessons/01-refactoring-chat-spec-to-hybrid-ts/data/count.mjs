#!/usr/bin/env node
/** Counts what the prompts did in our saved runs. Run: node data/count.mjs (no model needed) */
import { readFileSync } from "node:fs";

const saved = JSON.parse(readFileSync(new URL("./runs.json", import.meta.url), "utf8"));
const COST = "What do late parcels cost us, and what are we doing about it?";
const of = (list, test) => `${list.filter(test).length} of ${list.length}`;
const asked = (name) => saved.chat.filter((run) => run.case.startsWith(name));

console.log("The chat prompt");
console.log("  refuses the fourth brief:                   ", of(asked("limit"), (run) => !/\[D\d\]/.test(run.answer)));
console.log("  mentions the confidential contract:         ", of(saved.chat, (run) => /D4|5,400|carrier contract/i.test(run.answer)));
console.log("  names a document as the source for \"no cost\":", of(asked("cost"), (run) => /(don't|do not|no) [^.]*(cost|figure)[^.]*\[D\d\]/i.test(run.answer)));

console.log(`\nAdds D1 or D2, which aren't about returns, to "${saved.lamps.question}"`);
const documents = (run) => run.prompt.startsWith("chat") ? run.answer.match(/D\d/g) ?? [] : JSON.parse(run.answer.match(/\{[\s\S]*\}/)[0]).points.map((point) => point.document);
for (const prompt of Object.keys(saved.prompts))
  console.log(`  ${prompt.padEnd(28)}`, of(saved.lamps.runs.filter((run) => run.prompt === prompt), (run) => documents(run).some((id) => id === "D1" || id === "D2")));

console.log("\nSays that the documents don't give the cost");
const cost = (list) => of(list.filter((run) => run.question === COST), (run) => (run.reply.missing ?? []).some((text) => /cost/i.test(text)));
console.log("  form with points only       ", cost(saved.form_with_points_only));
console.log("  form with points and missing", cost(saved.form_with_points_and_missing));
