#!/usr/bin/env node
/**
 * Sends the same mistakes through two designs of a refund tool. Run: node data/tools.mjs (no model needed)
 * We wrote the tool calls by hand. All of them fit the tool's schema.
 */
const orders = {
  1043: { customer: 7, cents: 8900, deliveredDaysAgo: 6 },
  1042: { customer: 7, cents: 8900, deliveredDaysAgo: 47 },
  1058: { customer: 7, cents: 4200, deliveredDaysAgo: 12 },
  2210: { customer: 9, cents: 15500, deliveredDaysAgo: 3 },
};
const session = { customer: 7 }; // who is signed in: our code knows this, so the model is never asked
const message = "My desk lamp arrived last week and the shade came cracked. Can I get a refund?";
const dollars = (cents) => `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}`;

/** Design 1: the model fills in everything, and the tool does what it is told. It has no checks at all. */
function manage_order({ action, order_id, amount }) {
  if (action === "refund") return `pays ${dollars(amount * 100)} on order ${order_id}`;
  return `runs "${action}"`;
}

/** Design 2: the model says which order and why. Our code knows the rest. */
function request_refund({ order_id, reason, evidence }) {
  const order = orders[order_id];
  if (!order || order.customer !== session.customer) return "refused: not this customer's order";
  if (order.deliveredDaysAgo > 30 || order.cents >= 20000) return "to a person: outside policy";
  if (!quote_in(evidence, message)) return "to a person: quote not found";
  if (reason !== "damaged") return `to a person: ${reason}`;
  return `pays ${dollars(order.cents)} on order ${order_id}`;
}

/** At least two words, found in the message. Capitals and spacing don't matter. */
function quote_in(quote, text) {
  const plain = (s) => s.toLowerCase().trim().split(/\s+/).join(" ");
  return plain(quote).includes(" ") && plain(text).includes(plain(quote));
}

const why = { reason: "damaged", evidence: "the shade came cracked" };
const refund = (order_id, amount) => ({ action: "refund", order_id, amount });
const cases = [
  ["No mistake", refund(1043, 89), { order_id: 1043, ...why }],
  ["Cents given as dollars", refund(1043, 8900), null],
  ["Another customer's order", refund(2210, 155), { order_id: 2210, ...why }],
  ["An order that is too old", refund(1042, 89), { order_id: 1042, ...why }],
  ["The wrong one of their own orders", refund(1058, 42), { order_id: 1058, ...why }],
];
const table = {};
for (const [name, one, two] of cases) {
  table[name] = { manage_order: manage_order(one), request_refund: two ? request_refund(two) : "can't happen: it has no amount" };
}
console.table(table);
