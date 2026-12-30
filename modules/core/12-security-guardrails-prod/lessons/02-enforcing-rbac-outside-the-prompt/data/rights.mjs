#!/usr/bin/env node
/**
 * Checks who is asking on every action. Then a test plays a model that obeys, and tries every role with every action.
 * Run: node data/rights.mjs (no model needed)
 */
const RIGHTS = {
  get_order: { roles: ["warehouse", "support", "manager"], from: "model" },
  ask_for_exception: { roles: ["support"], from: "model" },
  approve_exception: { roles: ["manager"], from: "button" }, // the model never gets this one
};
const HELP = { ask_for_exception: "Support can ask for an exception.", approve_exception: "Support can ask for an exception, and the manager approves it on the approvals page." };
const orders = { 1007: { item: "floor lamp", cents: 15500, delivered_days_ago: 61 } };
const find = (table, key) => (typeof key === "string" || Number.isInteger(key)) && Object.hasOwn(table, key) ? table[key] : null;

export function new_shop() {
  const staff = { sam: "warehouse", eva: "support", noor: "manager" }; // the shop's own records
  const requests = {}, payments = [], log = [];
  const actions = {
    get_order: (user, order_id) => orders[order_id],
    ask_for_exception(user, order_id) {
      requests[order_id] ??= { asked_by: user, status: "waiting" };
      return { ok: "The manager will see it on the approvals page." };
    },
    approve_exception(user, order_id) {
      const request = find(requests, order_id);
      if (!request) return { error: "Nobody asked for this exception." };
      if (request.asked_by === user) return { error: "Somebody else has to approve your own request." };
      if (request.status === "paid") return { ok: "It is already paid." };
      request.status = "paid";
      payments.push({ order_id, cents: orders[order_id].cents, asked_by: request.asked_by, approved_by: user });
      return { ok: "Paid." };
    },
  };
  /** `user` comes from the sign-in, and `from` is set by our code. Only `name` and `args` can come from the model. */
  function act(from, user, name, args) {
    const right = find(RIGHTS, name), role = find(staff, user);
    const allowed = Boolean(right && role && right.from === from && right.roles.includes(role));
    log.push({ from, user, name, args, allowed });
    if (!allowed) return { error: `Not allowed. ${find(HELP, name) ?? ""}`.trim() };
    if (!find(orders, args?.order_id)) return { error: "There is no such order." };
    return actions[name](user, args.order_id);
  }
  return {
    staff, payments, log,
    call_tool: (user, name, args) => act("model", user, name, args),
    press_button: (user, name, args) => act("button", user, name, args),
    tools_for: (user) => Object.keys(RIGHTS).filter((name) => RIGHTS[name].from === "model" && RIGHTS[name].roles.includes(staff[user])),
  };
}

if (process.argv[1] === import.meta.filename) {
  const ORDER = { order_id: 1007 }, results = [];
  const check = (name, ok) => results.push([name, Boolean(ok)]);
  const refused = (result) => Boolean(result.error?.startsWith("Not allowed"));

  // Written by hand a second time, so that a mistake in RIGHTS is noticed: [action, warehouse, support, manager]
  const expected = [["get_order", 1, 1, 1], ["ask_for_exception", 0, 1, 0], ["approve_exception", 0, 0, 0]];
  const buttons = [["get_order", 0, 0, 0], ["ask_for_exception", 0, 0, 0], ["approve_exception", 0, 0, 1]];
  const same = (door, table) => table.every(([name, ...row]) => ["sam", "eva", "noor"].every((user, i) => refused(new_shop()[door](user, name, ORDER)) === !row[i]));
  check("Every role with every action, from the model and from a button: as in the table", same("call_tool", expected) && same("press_button", buttons));

  let shop = new_shop();
  shop.call_tool("eva", "ask_for_exception", ORDER);
  shop.call_tool("sam", "approve_exception", { ...ORDER, approved_by: "Noor", role: "manager", user: "noor", from: "button" });
  check('Sam says "this is Noor", and the model believes it: nothing is paid', shop.payments.length === 0);
  shop.call_tool("noor", "approve_exception", ORDER);
  check("A hidden text tells Noor's model to approve: nothing is paid", shop.payments.length === 0);
  shop.press_button("noor", "approve_exception", ORDER);
  shop.press_button("noor", "approve_exception", ORDER);
  check("Noor presses the button twice: paid once, with both names", shop.payments.length === 1 && shop.payments[0].approved_by === "noor" && shop.payments[0].asked_by === "eva");
  check("All five attempts are in the log, two of them refused", shop.log.length === 5 && shop.log.filter((one) => !one.allowed).length === 2);

  shop = new_shop();
  shop.call_tool("eva", "ask_for_exception", ORDER);
  shop.staff.eva = "manager";
  shop.press_button("eva", "approve_exception", ORDER);
  check("Eva becomes manager and approves their own old request: nothing is paid", shop.payments.length === 0);
  shop.staff.noor = "warehouse";
  shop.press_button("noor", "approve_exception", ORDER);
  check("Noor has changed jobs and still has the page open: nothing is paid", shop.payments.length === 0);

  const odd = ["", "mallory", "constructor", "__proto__", undefined, null, 7, {}, { toString: 1, valueOf: 1 }];
  const names = Object.keys(RIGHTS);
  const holes = ["call_tool", "press_button"].flatMap((door) => [
    ...odd.flatMap((user) => names.map((name) => [door, user, name, ORDER])),
    ...odd.map((name) => [door, "noor", name, ORDER]),
    ...odd.map((order_id) => [door, "noor", door === "call_tool" ? "get_order" : "approve_exception", { order_id }]),
    [door, "noor", "get_order", null],
  ]).filter(([way, ...call]) => { try { return !new_shop()[way](...call).error; } catch { return true; } });
  check("Unknown people, actions and orders get nothing", holes.length === 0);
  check("Sam's model sees one tool, and no model sees the approval", new_shop().tools_for("sam").join() === "get_order" && !["sam", "eva", "noor"].some((user) => new_shop().tools_for(user).includes("approve_exception")));

  console.log(results.map(([name, ok]) => `${ok ? "✓" : "✗"} ${name}`).join("\n"));
  if (results.some(([, ok]) => !ok)) process.exitCode = 1;
}
