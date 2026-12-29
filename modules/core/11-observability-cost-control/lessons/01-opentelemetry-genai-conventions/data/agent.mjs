/**
 * The support assistant that made steps.json: a loop that asks the model for one step, runs the tool, and asks again.
 * Usage: node agent.mjs <out.json> <before|after>:<customer|all>:<runs>... (needs Claude Code and costs a few cents)
 * "before" has two mistakes that we put there on purpose: list_orders returns every order, and delivery_status always
 * says "call again". Lesson 2 finds them. "after" is the corrected version.
 */
import { execFile } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { customers } from "./shop.mjs";

const MAX = 12;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const HEAD = `You are the support assistant of an online lamp shop. You help one signed-in customer. You work in steps. In each step, answer with one JSON object and nothing else.
To use a tool: {"tool": "<name>", "arguments": {...}}
To answer the customer and finish: {"answer": "<text>"}

Tools:
`;
const TAIL = `
- delivery_status {"order_id": number}: where the parcel is now, from the carrier.
- prepare_refund {"order_id": number, "reason": "damaged" | "late" | "wrong_item" | "changed_mind", "evidence": "words copied from the customer's message"}: checks the rules and prepares a refund. The customer confirms it later with a button.

Rules:
- Use the tools for facts. Never guess a delivery status or an order.
- Answer every question in the customer's message.
- Keep the answer under 80 words.`;
const LIST = {
  before: "- list_orders {}: the customer's orders.",
  after: `- list_orders {"item": string (optional)}: the customer's 5 newest orders, or the 5 newest with this item.`,
};

export const system = (version) => HEAD + LIST[version] + TAIL;

// The stand-ins wait like a database (15 ms) and a carrier's website (300 ms) might.
async function use(version, customer, name, a = {}) {
  await sleep(name === "delivery_status" ? 300 : 15);
  if (name === "list_orders") {
    if (version === "before") return customer.orders;
    const wanted = String(a.item ?? "").toLowerCase().replace(/s$/, "");
    const found = customer.orders.filter((one) => one.item.includes(wanted));
    const short = ({ order_id, item, quantity, price, ordered_days_ago, status, ship_to }) => ({ order_id, item, quantity, price, ordered_days_ago, status, ship_to });
    return { orders: found.slice(0, 5).map(short), more: Math.max(0, found.length - 5) };
  }
  const order = customer.orders.find((one) => one.order_id === a.order_id);
  if (!order) return { error: `This customer has no order ${a.order_id}. Call list_orders and use a number from there.` };
  if (name === "delivery_status") {
    if (order.status === "delivered") return { order_id: order.order_id, status: "delivered" };
    if (version === "before") return { order_id: order.order_id, status: "loading", message: "Still asking the carrier. Call again in a moment." };
    return { order_id: order.order_id, status: "unknown", message: "The carrier isn't answering right now. Don't call again. Tell the customer that it's on its way and that they can look again later." };
  }
  if (name === "prepare_refund") return { ok: true, message: `Ready to refund ${order.price} for order ${order.order_id}. Nothing is paid until the customer confirms.` };
  return { error: `There is no tool ${name}.` };
}

const ask = (instructions, text) => new Promise((res) => {
  const args = ["-p", "--model", "claude-haiku-5-5", "--safe-mode", "--tools", "", "--no-session-persistence", "--output-format", "json", "--system-prompt", instructions];
  const p = execFile("claude", args, { cwd: tmpdir(), maxBuffer: 1e7, timeout: 90000 }, (e, out) => {
    try {
      const r = JSON.parse(out);
      const j = JSON.parse(r.result.match(/\{[\s\S]*\}/)[0]);
      if (!j.tool && !j.answer) throw new Error("no step");
      res({ reply: j, ms: r.duration_api_ms, u: r.usage, cost: r.total_cost_usd });
    } catch {
      res(null);
    }
  });
  p.stdin.end(text);
});

async function run(version, id, n) {
  const customer = customers.find((one) => one.id === id), steps = [];
  let log = `Customer: ${customer.message}`;
  for (let i = 0; i < MAX; i++) {
    const r = (await ask(system(version), log)) ?? (await ask(system(version), log)) ?? (await ask(system(version), log));
    if (!r) return { version, customer: id, run: n, failed: true, steps };
    const step = { ms: r.ms, in: r.u.input_tokens, cache_read: r.u.cache_read_input_tokens || 0, cache_write: r.u.cache_creation_input_tokens || 0, out: r.u.output_tokens, cost: r.cost, reply: r.reply };
    steps.push(step);
    if (r.reply.answer) return { version, customer: id, run: n, steps };
    const t = performance.now();
    step.result = await use(version, customer, r.reply.tool, r.reply.arguments);
    step.tool_ms = Math.round(performance.now() - t);
    log += `\n\nYou: ${JSON.stringify(r.reply)}\nTool result: ${JSON.stringify(step.result)}`;
  }
  return { version, customer: id, run: n, limit: true, steps };
}

if (process.argv[1] === import.meta.filename) {
  const [file, ...jobs] = process.argv.slice(2);
  const all = existsSync(file) ? JSON.parse(readFileSync(file)) : [];
  const list = jobs.flatMap((j) => {
    const [v, who, n] = j.split(":");
    return (who === "all" ? customers.map((c) => c.id) : [+who]).flatMap((c) => Array.from({ length: +n }, (_, i) => [v, c, i + 1]));
  });
  await Promise.all([0, 1, 2, 3].map(async () => { let j; while ((j = list.shift())) all.push(await run(...j)); }));
  writeFileSync(file, JSON.stringify(all, null, 1));
  const sum = (r, f) => r.steps.reduce((s, x) => s + f(x), 0);
  for (const r of all) {
    const path = r.steps.map((s) => (s.reply.tool ? s.reply.tool + (s.reply.arguments?.order_id ?? s.reply.arguments?.item ?? "") : "ANSWER")).join(" > ");
    console.log(r.version, r.customer, r.run, r.failed ? "FAILED" : "", r.limit ? "LIMIT" : "", r.steps.length, "calls", sum(r, (x) => x.in + x.cache_read + x.cache_write), "in, cached", sum(r, (x) => x.cache_read), sum(r, (x) => x.out), "out", "$" + sum(r, (x) => x.cost).toFixed(5), "slowest", Math.max(...r.steps.map((x) => x.ms)), "sum", sum(r, (x) => x.ms), path);
  }
}
