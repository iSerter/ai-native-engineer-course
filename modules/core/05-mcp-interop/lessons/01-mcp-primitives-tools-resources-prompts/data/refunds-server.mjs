#!/usr/bin/env node
/**
 * An MCP server for refunds, and three assistants that use what it offers.
 * Run: node data/refunds-server.mjs (no model needed, nothing to install)
 *
 * The protocol itself is in mcp.mjs. Whose orders are these? Here it is always customer 7:
 * the last lesson of this module adds sign-in.
 */
import { randomUUID } from "node:crypto";
import { RpcError, ask, listen, mcp_server } from "./mcp.mjs";

const orders = {
  1042: { item: "desk lamp", cents: 8900, deliveredDaysAgo: 47 },
  1043: { item: "desk lamp", cents: 8900, deliveredDaysAgo: 6 },
};
const plans = new Map(); // what the customer's "Yes" will confirm
const queue = []; // what a person has been asked to decide
const dollars = (cents) => "$" + (cents / 100).toFixed(2);
const POLICY = "We refund damaged items within 30 days of delivery, if they cost less than $200. A person decides everything else.";
const allowed = (order) => order.deliveredDaysAgo <= 30 && order.cents < 20000;

function prepare_refund({ order_id, reason, evidence }) {
  if (!Object.hasOwn(orders, order_id))
    return { text: `This customer has no order ${order_id}. Call list_orders and use a number from there.`, isError: true };
  const order = orders[order_id];
  if (!allowed(order) || reason !== "damaged") {
    queue.push({ order_id, reason, evidence });
    return { text: "A person has to decide this one, and has been told. Don't ask again." };
  }
  plans.clear(); // one customer here, and a new plan replaces the old one
  const id = `plan_${randomUUID()}`;
  plans.set(id, { order_id, reason, evidence, cents: order.cents });
  return { text: `${id}: ready to refund ${dollars(order.cents)} for the ${order.item}, order ${order_id}. Nothing is paid until the customer confirms.` };
}

function refund_reply({ order_id }) {
  // This text goes into a prompt, so only a number that we know gets in.
  if (!/^\d+$/.test(order_id) || !Object.hasOwn(orders, order_id)) throw new RpcError(-32602, "order_id must be one of our order numbers");
  const { item, cents, deliveredDaysAgo } = orders[order_id];
  const decision = allowed(orders[order_id]) ? "within the policy" : "outside the policy";
  return [
    "Draft a kind, short reply to a customer who asked for a refund.",
    `Order ${order_id}: ${item}, ${dollars(cents)}, delivered ${deliveredDaysAgo} days ago. It is ${decision}.`,
    `Use only this policy: ${POLICY}`,
  ].join("\n");
}

export const server = mcp_server({
  name: "refunds",
  // The model picks a tool.
  tools: [
    {
      name: "prepare_refund",
      description: "Prepare a refund for one order. Nothing is paid until the customer confirms.",
      inputSchema: {
        type: "object",
        properties: {
          order_id: { type: "integer", description: "From list_orders" },
          reason: { type: "string", enum: ["damaged", "late", "wrong_item", "changed_mind", "unclear"] },
          evidence: { type: "string", minLength: 1, description: "Their exact words" },
        },
        required: ["order_id", "reason", "evidence"],
        additionalProperties: false,
      },
      run: prepare_refund,
    },
  ],
  // The app picks a resource.
  resources: [{ uri: "policy://refunds", name: "refund-policy", title: "Refund policy", mimeType: "text/plain", read: () => POLICY }],
  // The person picks a prompt.
  prompts: [
    {
      name: "refund_reply",
      title: "Draft a refund reply",
      arguments: [{ name: "order_id", description: "The order's number", required: true }],
      get: refund_reply,
    },
  ],
});

/** The server never sees the chat. The app does, so the app checks that the quote is real. */
const words = (s) => s.toLowerCase().trim().split(/\s+/).join(" ");
const quote_in = (quote, chat) => words(quote).includes(" ") && words(chat).includes(words(quote));

if (process.argv[1] === import.meta.filename) {
  const url = await listen(server);
  const say = (text) => console.log("  " + text.replaceAll("\n", "\n  "));
  const error = ({ code, message }) => say(`${code} ${message}`);

  console.log("What do you offer?");
  say("tools:     " + (await ask(url, "tools/list")).tools.map((t) => t.name));
  say("resources: " + (await ask(url, "resources/list")).resources.map((r) => r.uri));
  say("prompts:   " + (await ask(url, "prompts/list")).prompts.map((p) => p.title));

  console.log("\nWebsite chat: the app adds the policy to every chat");
  say((await ask(url, "resources/read", { uri: "policy://refunds" })).contents[0].text);

  console.log("\nPhone app: the model calls the tool (we wrote these calls by hand)");
  const chat = "My lamp arrived last week and the shade came cracked. Can I get a refund?";
  const calls = [
    { order_id: 1043, reason: "damaged", evidence: "the lamp is broken" },
    { order_id: 1034, reason: "damaged", evidence: "the shade came cracked" },
    { order_id: 1042, reason: "damaged", evidence: "the shade came cracked" },
    { order_id: 1043, reason: "damaged", evidence: "the shade came cracked" },
  ];
  for (const args of calls) {
    if (!quote_in(args.evidence, chat)) say(`${args.order_id}: not sent, "${args.evidence}" isn't in the chat`);
    else say(`${args.order_id}: ` + (await ask(url, "tools/call", { name: "prepare_refund", arguments: args })).content[0].text);
  }
  say(`saved plans: ${plans.size}, waiting for a person: ${queue.length}`);

  console.log("\nSupport desk: a person picks 'Draft a refund reply' from a menu");
  say((await ask(url, "prompts/get", { name: "refund_reply", arguments: { order_id: "1042" } })).messages[0].content.text);

  console.log("\nA model tries to confirm the refund itself");
  await ask(url, "tools/call", { name: "confirm_refund", arguments: { plan_id: "plan_1" } }).catch(error);
  server.close();
}
