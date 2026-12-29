#!/usr/bin/env node
/**
 * One reply asks for the same refund twice. Which key stops the second payment?
 * Run: node data/twice.mjs (no model needed)
 * We wrote the calls by hand, and the payment service is a small stand-in that waits a moment, as a real one would.
 */
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const reply = [
  { id: "call_1", tool: "request_refund", args: { order_id: 1043, reason: "damaged", evidence: "the shade came cracked" } },
  { id: "call_2", tool: "request_refund", args: { order_id: 1043, reason: "damaged", evidence: "came cracked" } },
];

/** Remembers the answer for each key and gives it again. While the first is still running, it says so, as Stripe does. */
function paymentService() {
  const seen = new Map();
  const paid = [];
  return {
    paid,
    async refund(order_id, cents, key) {
      if (key && seen.has(key)) return seen.get(key);
      if (key) seen.set(key, { stillRunning: true });
      await wait(20);
      paid.push(cents);
      const answer = { refund: `re_${paid.length}` };
      if (key) seen.set(key, answer);
      return answer;
    },
  };
}

const keys = {
  "no key": () => undefined,
  "the call's ID": (call) => call.id,
  "all the arguments": (call) => JSON.stringify(call.args),
  "the action: refund:1043": (call) => `refund:${call.args.order_id}`,
};

async function run(calls, keyFor, together) {
  const orders = { 1043: { cents: 8900, refund: null } };
  const service = paymentService();
  const tool = async (call) => {
    const order = orders[call.args.order_id];
    if (order.refund) return `refunded, ${order.refund}`; // the same answer as the first time
    let result;
    for (let tries = 0; tries < 5; tries++) {
      result = await service.refund(call.args.order_id, order.cents, keyFor(call));
      if (!result.stillRunning) break;
      await wait(15); // then ask again with the same key
    }
    if (result.stillRunning) return "still running, not known yet";
    order.refund = result.refund;
    return `refunded, ${order.refund}`;
  };
  const results = [];
  if (together) results.push(...(await Promise.all(calls.map(tool))));
  else for (const call of calls) results.push(await tool(call));
  return { paid: `$${service.paid.reduce((a, b) => a + b, 0) / 100}`, results: results.join(" | ") };
}

const table = {};
for (const [name, keyFor] of Object.entries(keys)) {
  const together = await run(reply, keyFor, true);
  const inOrder = await run(reply, keyFor, false);
  table[name] = { "at the same time": together.paid, "one after the other": inOrder.paid, "results, same time": together.results, "results, in order": inOrder.results };
}
console.table(table);

/** The dispatcher from the lesson: look-ups together, actions in order, one result for each call. The waits are made up. */
const waits = { list_orders: 140, check_delivery: 300, request_refund: 20 };
const onlyReads = new Set(["list_orders", "check_delivery"]);
async function runCalls(calls, runTool) {
  const results = {};
  const runOne = async (call) => {
    try {
      results[call.id] = await runTool(call);
    } catch {
      results[call.id] = "failed";
    }
  };
  await Promise.all(calls.filter((c) => onlyReads.has(c.tool)).map(runOne));
  for (const call of calls.filter((c) => !onlyReads.has(c.tool))) await runOne(call);
  return calls.map((call) => ({ id: call.id, result: results[call.id] }));
}

const lookups = [
  { id: "call_1", tool: "list_orders", args: {} },
  { id: "call_2", tool: "check_delivery", args: { order_id: 1043 } },
  { id: "call_3", tool: "check_delivery", args: { order_id: 1058 } },
];
const pretend = async (call) => {
  if (call.args.order_id === 1058) throw new Error("carrier is down");
  await wait(waits[call.tool]);
  return "ok";
};
const start = performance.now();
const results = await runCalls(lookups, pretend);
console.log("three look-ups, one of them fails:", results.map((r) => `${r.id} ${r.result}`).join(", "));
console.log(`waits of 140 and 300 ms took about ${Math.round((performance.now() - start) / 10) * 10} ms`);
