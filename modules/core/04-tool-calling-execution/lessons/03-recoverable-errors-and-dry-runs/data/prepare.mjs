#!/usr/bin/env node
/**
 * Mistakes that cost nothing: clear errors, and a refund that is prepared before it is paid.
 * Run: node data/prepare.mjs (no model needed). We wrote the calls by hand.
 */
const orders = {
  1042: { customer: 7, item: "desk lamp", cents: 8900, deliveredDaysAgo: 47, refund: null },
  1043: { customer: 7, item: "desk lamp", cents: 8900, deliveredDaysAgo: 6, refund: null },
  1058: { customer: 7, item: "table lamp", cents: 4200, deliveredDaysAgo: 12, refund: null },
  2210: { customer: 9, item: "floor lamp", cents: 15500, deliveredDaysAgo: 3, refund: null },
};
const messages = "My lamp arrived last week and the shade came cracked. Can I get a refund?";
const paid = new Map(); // key and refund; stands in for the payment service
const plans = new Map();
let made = 0;
const dollars = (cents) => "$" + (cents / 100).toFixed(2);
const plain = (s) => s.toLowerCase().trim().split(/\s+/).join(" ");
const quote_in = (quote, text) => plain(quote).includes(" ") && plain(text).includes(plain(quote));
const queue = []; // what a person has been asked to decide
const to_person = (why) => queue.push(why);
const auto_refundable = (order) => order.deliveredDaysAgo <= 30 && order.cents < 20000 && !order.refund;
const refund_message = (order) => `refunded ${dollars(order.cents)}, refund ${order.refund}`;

/** The first version: whatever goes wrong inside comes out as it is. */
function first_version(session, { order_id }) {
  const order = Object.entries(orders).find(([id, o]) => id === String(order_id) && o.customer === session.customer)?.[1];
  return dollars(order.cents);
}

/** The checks. A problem is for the model, which can fix it, or for a person, who has to decide. */
function check_refund(session, { order_id, reason, evidence }) {
  const model = (message) => ({ for: "model", message });
  const person = (message) => ({ for: "person", message });
  if (!order_id) return model("order_id is missing. Call list_orders and use a number from there.");
  if (!evidence) return model("evidence is missing. Copy the customer's exact words.");
  const order = orders[order_id];
  if (!order || order.customer !== session.customer) return model(`This customer has no order ${order_id}. Call list_orders and use a number from there.`);
  if (order.refund) return model(`Nothing to do: ${refund_message(order)}. Tell the customer.`);
  if (!auto_refundable(order)) return person(`order ${order_id}: outside policy`);
  if (!quote_in(evidence, messages)) return model("The evidence isn't in the customer's messages. Copy their exact words.");
  if (reason !== "damaged") return person(`order ${order_id}: ${reason}`);
  return null;
}

/** The model's tool. It pays nothing. */
function prepare_refund(session, args) {
  const problem = check_refund(session, args);
  if (problem?.for === "model") return `error: ${problem.message}`;
  if (problem?.for === "person") {
    to_person(problem.message);
    return "A person has to decide this one, and has been told. Don't ask again.";
  }
  const order = orders[args.order_id];
  for (const [id, plan] of plans) if (plan.customer === session.customer) plans.delete(id); // a new plan replaces the old one
  const id = `plan_${++made}`;
  plans.set(id, { customer: session.customer, order_id: args.order_id, reason: args.reason, cents: order.cents });
  return `${id}: ready to refund ${dollars(order.cents)} for the ${order.item}, order ${args.order_id}, reason: ${args.reason}. Nothing is paid until the customer confirms.`;
}

const load_plan = (session, id) => (plans.get(id)?.customer === session.customer ? plans.get(id) : undefined);

/** The customer's "No". */
function cancel_plan(session, plan_id) {
  if (load_plan(session, plan_id)) plans.delete(plan_id);
  return "plan deleted";
}

/** The customer's "Yes". The model can't call it, and the customer reads what it returns. */
function confirm_refund(session, plan_id) {
  const plan = load_plan(session, plan_id);
  if (!plan) return "This refund is no longer open. Please ask again.";
  const order = orders[plan.order_id];
  if (order.refund) return refund_message(order);
  if (!auto_refundable(order) || order.cents !== plan.cents) {
    to_person(`order ${plan.order_id}: changed since the customer saw the plan`);
    return "Something has changed since then. A person will look at it.";
  }
  const key = `refund:${plan.order_id}`;
  if (!paid.has(key)) paid.set(key, { id: `re_${paid.size + 1}`, cents: plan.cents });
  order.refund = paid.get(key).id;
  return refund_message(order);
}

const session = { customer: 7 };
const why = { reason: "damaged", evidence: "the shade came cracked" };
const total = () => dollars([...paid.values()].reduce((sum, r) => sum + r.cents, 0));
const show = (label, value) => console.log(`${label}\n    ${value}   [paid so far: ${total()}]`);

try {
  first_version(session, { order_id: 1034 });
} catch (error) {
  show("first version, order 1034 (two digits swapped)", String(error));
}
show("prepare 1034", prepare_refund(session, { order_id: 1034, ...why }));
show("prepare without a quote", prepare_refund(session, { order_id: 1043, reason: "damaged" }));
show("prepare with an invented quote", prepare_refund(session, { order_id: 1043, reason: "damaged", evidence: "the lamp is broken" }));
show("prepare 2210, another customer's", prepare_refund(session, { order_id: 2210, ...why }));
show("prepare 1042, which is 47 days old", prepare_refund(session, { order_id: 1042, ...why }));
show("prepare 1058, the wrong lamp", prepare_refund(session, { order_id: 1058, ...why }));
show('the customer reads "table lamp" and says no', cancel_plan(session, "plan_1"));
show("somebody presses yes on the refused plan", confirm_refund(session, "plan_1"));
show("prepare 1043, the right lamp", prepare_refund(session, { order_id: 1043, ...why }));
show("customer 9 tries to confirm plan_2", confirm_refund({ customer: 9 }, "plan_2"));
show("customer 7 confirms plan_2", confirm_refund(session, "plan_2"));
show("customer 7 presses again", confirm_refund(session, "plan_2"));
show("prepare 1058 again", prepare_refund(session, { order_id: 1058, ...why }));
orders[1058].deliveredDaysAgo = 31;
show("plan_3 is confirmed weeks later", confirm_refund(session, "plan_3"));
console.log("a person has been asked about:", queue);
