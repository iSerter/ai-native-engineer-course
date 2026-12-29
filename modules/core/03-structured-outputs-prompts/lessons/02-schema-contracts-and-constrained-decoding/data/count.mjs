#!/usr/bin/env node
/**
 * Counts what each check catches. Run: node data/count.mjs (no model needed)
 * The quote check fails if the words aren't in the message, or if there are fewer than two.
 * Uses the replies saved in module 2, lesson 2: 80 messages, two models, the same prompt and schema.
 */
import fs from "node:fs";

const saved = new URL("../../../../02-model-routing-economics/lessons/02-tiered-model-routing/data/replies.json", import.meta.url);
const rows = JSON.parse(fs.readFileSync(saved, "utf8"));

const outcome = (reply, answer) => {
  if (reply.end !== "complete") return "cut off, so it doesn't fit the schema";
  if (!reply.quote_found) return "fits, but the quote check fails";
  if (reply.reason !== answer) return "passes every check, wrong reason";
  return "passes every check, right reason";
};

const table = {};
for (const model of ["small", "large"]) {
  for (const row of rows) {
    const kind = outcome(row[model], row.right_answer);
    table[kind] ??= { small: 0, large: 0 };
    table[kind][model]++;
  }
}
console.table(table);
const pays = (model) => rows.filter((r) => outcome(r[model], r.right_answer).endsWith("wrong reason") && r[model].reason === "damaged").length;
console.log(`Wrong and pays a refund: small ${pays("small")}, large ${pays("large")}`);
const vague = rows.filter((r) => r.right_answer === "unclear");
console.log(`Unclear messages: ${vague.length}. The model said so: small ${vague.filter((r) => r.small.reason === "unclear").length}, large ${vague.filter((r) => r.large.reason === "unclear").length}`);
