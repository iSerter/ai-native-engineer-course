#!/usr/bin/env node
/**
 * Prints the lesson's comparison table from saved replies. Run: node data/compare.mjs
 *
 * replies.json holds 80 messages we wrote, the answer a careful person would give, and one reply
 * from each model at temperature 0, with replies limited to 50 tokens: small is granite4:3b, large is
 * gemma4:12b-it-qat, both in Ollama. quote_found is false for a reply that was cut off.
 * The rules were chosen after seeing set 1. Set 2 was written afterwards and run once.
 */
import fs from "node:fs";

const rows = JSON.parse(fs.readFileSync(new URL("./replies.json", import.meta.url), "utf8"));

// Dollars per million tokens, December 2026: Claude Haiku 5.5 and GPT-6 Luna, Claude Sonnet 5 and GPT-6 Sol
const SMALL = { in: 0.1, out: 0.5 };
const LARGE = { in: 2, out: 10 };
const cost = (reply, price) => (reply.tokens_in * price.in + reply.tokens_out * price.out) / 1e6;

const sendUp = {
  "Small model only": () => false,
  "Check fails, or it says unclear": ({ small }) => !small.quote_found || small.reason === "unclear",
  "More than 20 words": ({ message }) => message.split(/\s+/).length > 20,
  "Check fails, or it says damaged": ({ small }) => !small.quote_found || small.reason === "damaged",
  "Large model only": null,
};

const pays = (reply) => reply.quote_found && reply.reason === "damaged";
const count = (list) => list.filter(Boolean).length;

const table = Object.entries(sendUp).map(([rule, test]) => {
  const results = rows.map((row) => {
    const up = !test || test(row);
    const reply = up ? row.large : row.small;
    const spent = (test ? cost(row.small, SMALL) : 0) + (up ? cost(row.large, LARGE) : 0);
    return { set: row.set, up, spent, paid: pays(reply), owed: row.right_answer === "damaged", right: reply.reason === row.right_answer };
  });
  const wrong = (set) => count(results.map((r) => r.set === set && r.paid && !r.owed));
  return {
    rule,
    "sent up": count(results.map((r) => r.up)),
    right: count(results.map((r) => r.right)),
    "wrong refunds, set 1": wrong(1),
    "wrong refunds, set 2": wrong(2),
    "genuine refunds paid": count(results.map((r) => r.paid && r.owed)),
    "$ per 100k": Number(((results.reduce((sum, r) => sum + r.spent, 0) / rows.length) * 100_000).toFixed(2)),
  };
});
console.log(`${rows.length} messages, ${count(rows.map((r) => r.right_answer === "damaged"))} genuine damage claims`);
console.table(table);
