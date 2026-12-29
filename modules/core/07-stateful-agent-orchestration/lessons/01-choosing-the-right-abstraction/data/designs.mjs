#!/usr/bin/env node
/**
 * "Why did returns go up in December?", answered with three designs.
 * Run: node data/designs.mjs (nothing to install, no model needed)
 *
 * The first three steps of the chain run for real, with saved replies. For the rest we only add up what
 * would be sent. The agent takes the shortest way it can, without one wrong turn.
 * counts.json holds the token counts, made with count.mjs.
 */
import { readFileSync } from "node:fs";
import { reading_tokens, readings, returns, shipped, truth } from "./returns.mjs";

export const question = "Why did returns go up in December?";
const read_prompt = readFileSync(
  new URL("../../../../03-structured-outputs-prompts/lessons/01-prompts-as-versioned-code/data/refund_reason/prompt.md", import.meta.url), "utf8"
);

// The chain: four steps that are always the same.
export const get_returns = (months) => returns.filter(({ month }) => months.includes(month));
export const read = ({ id }, from = readings) => from.find((r) => r.id === id).reason;
export function count_by(rows) {
  const counts = {};
  for (const { month, warehouse, reason } of rows) {
    counts[reason] ??= { November: { "RTM-1": 0, "RTM-2": 0 }, December: { "RTM-1": 0, "RTM-2": 0 } };
    counts[reason][month][warehouse]++;
  }
  return counts;
}
export const chain = (from) => count_by(get_returns(["November", "December"]).map((row) => ({ ...row, reason: read(row, from) })));

// What each design sends.
const write_prompt = "Write two sentences for the shop manager that answer the question. Use only the numbers below.";
const row_text = ({ id, month, warehouse, message }) => JSON.stringify({ id, month, warehouse, message });
const rows = (month) => returns.filter((r) => r.month === month).map(row_text);
const agent_prompt = "You answer questions about the shop. Use the tools to look things up. When you know the answer, write it in two sentences for the shop manager.";
const tools = [
  { name: "get_returns", description: "Lists the returns of one month, with the customer's message.", input: { month: "string" } },
  { name: "get_shipped", description: "How many lamps each warehouse sent out in one month.", input: { month: "string" } },
  { name: "get_order", description: "Returns one order of this shop.", input: { order_id: "number" } },
  { name: "track_parcel", description: "Where a parcel is, and when it was delivered.", input: { tracking_number: "string" } },
].map((tool) => JSON.stringify(tool));
const call = (name, input) => JSON.stringify({ name, input });

const agent_start = [agent_prompt, ...tools, question];
// It asks for everything it needs in one reply, and gets it all back at once.
const looked_up = [
  call("get_returns", { month: "November" }), ...rows("November"),
  call("get_returns", { month: "December" }), ...rows("December"),
  call("get_shipped", { month: "November" }), JSON.stringify(shipped.November),
  call("get_shipped", { month: "December" }), JSON.stringify(shipped.December),
];
export const requests = {
  "One call": [[write_prompt, question, ...rows("November"), ...rows("December"), JSON.stringify(shipped)]],
  Chain: [...returns.map(({ message }) => [read_prompt, message]), [write_prompt, question, JSON.stringify(chain()), JSON.stringify(shipped)]],
  Agent: [agent_start, [...agent_start, ...looked_up]], // the second call sends the first one again
};

if (process.argv[1] === import.meta.filename) {
  const saved = JSON.parse(readFileSync(new URL("counts.json", import.meta.url), "utf8"));
  const count = (text) => saved[text] ?? (() => { throw new Error("New text: run count.mjs again"); })();

  for (const month of ["November", "December"]) {
    const n = rows(month).length, sent = shipped[month]["RTM-1"] + shipped[month]["RTM-2"];
    console.log(`${month}: ${n} returns of ${sent} lamps, ${((n / sent) * 100).toFixed(1)}%`);
  }
  const table = (counts) => Object.fromEntries(Object.entries(counts).map(([reason, c]) => [reason, {
    November: c.November["RTM-1"] + c.November["RTM-2"], December: c.December["RTM-1"] + c.December["RTM-2"], "December, RTM-2": c.December["RTM-2"],
  }]));
  console.log("\nThe chain, with the replies of a real model"); console.table(table(chain()));
  console.log("The same, as a careful person reads the messages"); console.table(table(chain(truth)));
  console.log(`The model and the person agree on ${returns.filter((r) => read(r) === read(r, truth)).length} of ${returns.length} messages`);

  // Dollars per million tokens, December 2026: Claude Sonnet 5 and GPT-6 Sol
  const PRICE = { in: 2, out: 10 };
  const ANSWER = 35, TOOL_CALLS = 60; // tokens, about: two sentences, and four short tool calls
  const written = { "One call": ANSWER, Chain: reading_tokens + ANSWER, Agent: TOOL_CALLS + ANSWER };

  console.log("\nWhat each design sends");
  for (const [name, list] of Object.entries(requests)) {
    const sizes = list.map((parts) => parts.reduce((sum, part) => sum + count(part), 0));
    console.log(`  ${name.padEnd(9)} ${String(list.length).padStart(3)} calls, ${String(sizes.reduce((a, b) => a + b, 0)).padStart(6)} input tokens, the longest prompt has ${Math.max(...sizes)}, ` +
      `${((sizes.reduce((a, b) => a + b, 0) * PRICE.in + written[name] * PRICE.out) / 1e4).toFixed(1)} cents with the replies`);
  }
}
