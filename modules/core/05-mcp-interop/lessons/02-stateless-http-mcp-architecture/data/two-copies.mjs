#!/usr/bin/env node
/**
 * Two copies of the refunds server, and a load balancer that takes turns between them, all in one program.
 * Run: node data/two-copies.mjs (no model needed, nothing to install). We wrote the calls by hand.
 *
 * The protocol itself is in the last lesson's mcp.mjs. The signed-in customer is always number 7:
 * the next lesson adds sign-in.
 */
import http from "node:http";
import { randomUUID } from "node:crypto";
import { ask, listen, mcp_server } from "../../01-mcp-primitives-tools-resources-prompts/data/mcp.mjs";

const customer = 7;
const DAY = 24 * 60 * 60 * 1000;
const orders = { 1043: { item: "desk lamp", cents: 8900 } }; // the last lesson has the checks on age, amount and reason

/** One copy of the server. `plans` is where it keeps its plans: its own memory, or a shared table. */
export const copy = (plans) =>
  mcp_server({
    name: "refunds",
    tools: [
      {
        name: "prepare_refund",
        description: "Prepare a refund for one order. Nothing is paid until the customer confirms. Returns a plan ID, which expires after 24 hours.",
        inputSchema: {
          type: "object",
          properties: {
            order_id: { type: "integer" },
            reason: { type: "string", enum: ["damaged", "late", "wrong_item", "changed_mind", "unclear"] },
            evidence: { type: "string", minLength: 1 },
          },
          required: ["order_id", "reason", "evidence"],
          additionalProperties: false,
        },
        run({ order_id, reason, evidence }) {
          const order = orders[order_id];
          if (!order) return { text: `This customer has no order ${order_id}. Call list_orders and use a number from there.`, isError: true };
          for (const [id, plan] of plans) if (plan.customer === customer) plans.delete(id); // a new plan replaces the old one
          const id = `plan_${randomUUID()}`;
          plans.set(id, { customer, order_id, reason, evidence, cents: order.cents, expires: Date.now() + DAY, state: "waiting for the customer's yes" });
          return { text: `${id}: ready to refund $${(order.cents / 100).toFixed(2)} for the ${order.item}, order ${order_id}.` };
        },
      },
      {
        name: "refund_status",
        description: "Look up a refund by its plan ID.",
        inputSchema: { type: "object", properties: { plan_id: { type: "string" } }, required: ["plan_id"], additionalProperties: false },
        run({ plan_id }) {
          const plan = plans.get(plan_id);
          if (plan?.customer !== customer || plan.expires < Date.now())
            return { text: "No open plan with that ID. If the customer still wants the refund, prepare a new one.", isError: true };
          return { text: `Order ${plan.order_id}: ${plan.state}.` };
        },
      },
    ],
  });

/** Sends each request to the next copy that is still running. */
export async function balance(copies) {
  const urls = await Promise.all(copies.map(listen));
  const stats = { last: "" };
  let turn = 0;
  const front = http.createServer(async (request, response) => {
    const body = Buffer.concat(await request.toArray());
    const running = urls.map((_, i) => i).filter((i) => copies[i].listening);
    const i = running[turn++ % running.length];
    stats.last = "AB"[i];
    const onward = http.request(urls[i], { method: request.method, headers: request.headers }, (reply) => {
      response.writeHead(reply.statusCode, reply.headers);
      reply.pipe(response);
    });
    onward.on("error", () => response.writeHead(502).end());
    onward.end(body);
  });
  return { url: await listen(front), stats, stop: () => [front, ...copies].forEach((server) => server.listening && server.close()) };
}

async function story(copies) {
  const site = await balance(copies);
  const call = async (name, args) => {
    const { content } = await ask(site.url, "tools/call", { name, arguments: args });
    console.log(`  copy ${site.stats.last}  ${name.padEnd(14)}  ${content[0].text.replace(/(plan_.{4})[^:]*/, "$1...")}`);
    return content[0].text;
  };
  const plan = await call("prepare_refund", { order_id: 1043, reason: "damaged", evidence: "the shade came cracked" });
  const plan_id = plan.split(":")[0];
  await call("refund_status", { plan_id });
  await call("refund_status", { plan_id });
  await new Promise((done) => copies[0].close(done).closeAllConnections());
  console.log("  copy A is switched off");
  await call("refund_status", { plan_id });
  return site;
}

if (process.argv[1] === import.meta.filename) {
  console.log("Each copy keeps its plans in its own memory");
  (await story([copy(new Map()), copy(new Map())])).stop();

  console.log("\nBoth copies keep their plans in one table (a Map stands in for the database)");
  const table = new Map();
  const site = await story([copy(table), copy(table)]);

  console.log("\nHow long may the tool list be kept?");
  const { tools, ttlMs, cacheScope } = await ask(site.url, "tools/list");
  console.log(`  ${tools.length} tools, ${ttlMs / 60_000} minutes, ${cacheScope}`);

  console.log("\nA client that speaks another version is told which one to use");
  await ask(site.url, "tools/list", {}, { version: "2025-11-25" }).catch((e) => console.log(`  ${e.code} ${e.message}, supported: ${e.data.supported}`));
  site.stop();
}
