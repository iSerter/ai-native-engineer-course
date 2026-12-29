#!/usr/bin/env node
/**
 * A refund that needs a person: ask, stop, and continue when the answer comes.
 * Run: node data/approvals.mjs (Node 22.13 or newer, nothing to install, no model needed)
 *
 * "now" is a number of hours, so the tests can jump to tomorrow. The payment service is a stand-in
 * that treats keys as in module 4: a key it has seen pays nothing new.
 */
import { DatabaseSync } from "node:sqlite";

const HOURS_TO_ANSWER = 48;
const HOURS_KEY_LIVES = 24; // the payment service may forget a key after this

export function open_shop() {
  const db = new DatabaseSync(":memory:"); // a real shop uses a file or a server, so it survives a restart
  db.exec(`
    CREATE TABLE orders (id INTEGER PRIMARY KEY, amount_cents INTEGER NOT NULL, refund_id TEXT); -- the amount that isn't refunded yet
    CREATE TABLE approvals (
      id           INTEGER PRIMARY KEY,
      order_id     INTEGER NOT NULL,
      amount_cents INTEGER NOT NULL,      -- what the person sees and decides about
      reason       TEXT NOT NULL,
      evidence     TEXT NOT NULL,         -- the customer's own words
      rule         TEXT NOT NULL,         -- why a person has to decide
      asked_by     TEXT NOT NULL,
      asked_at     INTEGER NOT NULL,
      status       TEXT NOT NULL DEFAULT 'waiting',  -- approved, paying, paid, refused, outdated, expired
      decided_by   TEXT,
      paying_at    INTEGER
    );
    CREATE UNIQUE INDEX one_open_request ON approvals (order_id) WHERE status IN ('waiting', 'approved', 'paying');
    INSERT INTO orders VALUES (1107, 26700, NULL), (1108, 26700, NULL);
  `);
  const paid = new Map(), broken = new Set();
  const pay = (key, amount_cents) => {
    if (broken.has(key)) throw new Error("the payment was refused");
    if (!paid.has(key)) paid.set(key, amount_cents);
    return `re_${key}`;
  };
  return { db, pay, broken, total_paid: () => [...paid.values()].reduce((a, b) => a + b, 0) / 100 };
}

/** The workflow ends here. Nothing waits in memory. */
export function ask({ db }, { order_id, amount_cents, reason, evidence, rule, asked_by }, now) {
  db.prepare("INSERT INTO approvals (order_id, amount_cents, reason, evidence, rule, asked_by, asked_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING")
    .run(order_id, amount_cents, reason, evidence, rule, asked_by, now);
  return db.prepare("SELECT id FROM approvals WHERE order_id = ? AND status IN ('waiting', 'approved', 'paying')").get(order_id).id;
}

/** The person's click. Only the first answer counts, and only while the request is open. */
export function decide({ db }, id, person, answer, now) {
  if (!person.may_approve) return "You may not decide about refunds.";
  if (answer !== "approved" && answer !== "refused") return "Say approved or refused.";
  const request = db.prepare("SELECT asked_by FROM approvals WHERE id = ?").get(id);
  if (request?.asked_by === person.name) return "You asked for this one. Somebody else has to decide.";
  const { changes } = db
    .prepare("UPDATE approvals SET status = ?, decided_by = ? WHERE id = ? AND status = 'waiting' AND asked_at > ?")
    .run(answer, person.name, id, now - HOURS_TO_ANSWER);
  return changes === 1 ? answer : "This request is no longer open.";
}

/** Runs after an approval, and again for every unfinished request. Two runs may overlap, so every change checks the status. */
export function continue_refund(shop, id, now, { crash = () => {}, meanwhile = () => {} } = {}) {
  const { db, pay } = shop;
  const request = db.prepare("SELECT * FROM approvals WHERE id = ? AND status IN ('approved', 'paying')").get(id);
  if (!request) return "nothing to do";
  meanwhile(); // only for the tests: something else happens here
  const change = (from, to) =>
    db.prepare("UPDATE approvals SET status = ?, paying_at = coalesce(paying_at, ?) WHERE id = ? AND status = ?").run(to, to === "paying" ? now : null, id, from).changes === 1;

  if (request.status === "approved") {
    const order = db.prepare("SELECT * FROM orders WHERE id = ?").get(request.order_id);
    if (order.refund_id || order.amount_cents !== request.amount_cents) {
      db.exec("BEGIN"); // both or neither, so that a crash here can't lose the customer
      const mine = change("approved", "outdated"); // the person said yes to something else, so ask again
      if (mine && !order.refund_id && order.amount_cents > 0) ask(shop, { ...request, amount_cents: order.amount_cents }, now);
      db.exec("COMMIT");
      return mine ? "outdated" : "another run has it";
    }
    if (!change("approved", "paying")) return "another run has it"; // from here on we may have paid, so never go back
  } else if (now - request.paying_at > HOURS_KEY_LIVES) {
    return "a person has to look up whether this was paid";
  }
  const refund_id = pay(`refund:${request.order_id}`, request.amount_cents);
  crash();
  db.exec("BEGIN");
  db.prepare("UPDATE orders SET refund_id = ? WHERE id = ?").run(refund_id, request.order_id);
  change("paying", "paid");
  db.exec("COMMIT");
  return "paid";
}

/** Runs when the program starts, and every hour. Returns what a person has to hear about. */
export function every_hour(shop, now) {
  const tell = [];
  const unfinished = shop.db.prepare("SELECT id, order_id FROM approvals WHERE status IN ('approved', 'paying')").all();
  for (const { id, order_id } of unfinished) {
    try {
      const result = continue_refund(shop, id, now);
      if (result.startsWith("a person")) tell.push(`order ${order_id}: ${result}`);
    } catch (error) {
      tell.push(`order ${order_id}: ${error.message}`); // one bad payment mustn't stop the others
    }
  }
  const expired = shop.db.prepare("UPDATE approvals SET status = 'expired' WHERE status = 'waiting' AND asked_at <= ? RETURNING order_id").all(now - HOURS_TO_ANSWER);
  for (const { order_id } of expired) tell.push(`order ${order_id}: nobody answered`);
  return tell;
}

if (process.argv[1] === import.meta.filename) {
  const request = { order_id: 1107, amount_cents: 26700, reason: "damaged", evidence: "all three shades are cracked", rule: "$200 or more", asked_by: "refund service" };
  const eva = { name: "Eva", may_approve: true };
  const tom = { name: "Tom", may_approve: true };
  const kim = { name: "Kim", may_approve: false };
  const status = ({ db }, id) => db.prepare("SELECT status FROM approvals WHERE id = ?").get(id).status;
  const change_order = ({ db }) => db.prepare("UPDATE orders SET amount_cents = 17800 WHERE id = 1107").run();
  const die_after_paying = (shop, id) => {
    try {
      continue_refund(shop, id, 16, { crash: () => { throw new Error("dead"); } });
    } catch {
      // the program is gone, and the database is still there
    }
  };
  const line = (what, dollars, end, extra) => console.log(`${what.padEnd(60)} $${String(dollars).padEnd(4)} ${end}${extra ? `; ${extra}` : ""}`);
  const test = (what, run) => {
    const shop = open_shop();
    const id = ask(shop, request, 0);
    const extra = run(shop, id);
    line(what, shop.total_paid(), status(shop, id), extra);
  };

  // The program waits in memory, and is restarted during the night.
  let waiting = new Map([[1, () => "paid"]]);
  waiting = new Map(); // the restart
  line("Waiting in memory, restarted before the answer", 0, waiting.get(1)?.() ?? "nobody is waiting for this answer");

  test("Approved the next morning", (shop, id) => { decide(shop, id, eva, "approved", 16); continue_refund(shop, id, 16); });
  test("Refused", (shop, id) => { decide(shop, id, eva, "refused", 16); continue_refund(shop, id, 16); });
  test("Eva approves, then Tom refuses", (shop, id) => {
    decide(shop, id, eva, "approved", 16);
    const late = decide(shop, id, tom, "refused", 16);
    continue_refund(shop, id, 16);
    return `Tom sees: ${late}`;
  });
  test("Both approve, and both clicks continue the refund", (shop, id) => {
    for (const person of [eva, tom]) decide(shop, id, person, "approved", 16);
    for (const _click of [1, 2]) continue_refund(shop, id, 16);
  });
  test("One lamp was refunded by phone, then approved", (shop, id) => {
    change_order(shop);
    decide(shop, id, eva, "approved", 16);
    continue_refund(shop, id, 16);
    return `new request for $${shop.db.prepare("SELECT amount_cents FROM approvals WHERE status = 'waiting'").get().amount_cents / 100}`;
  });
  test("The program dies right after paying, and starts again", (shop, id) => {
    decide(shop, id, eva, "approved", 16);
    die_after_paying(shop, id);
    const before = status(shop, id);
    every_hour(shop, 17);
    return `before the restart: ${before}`;
  });
  test("The same, and the order changes before the restart", (shop, id) => {
    decide(shop, id, eva, "approved", 16);
    die_after_paying(shop, id);
    change_order(shop);
    every_hour(shop, 17);
  });
  test("The same, but it starts again three days later", (shop, id) => {
    decide(shop, id, eva, "approved", 16);
    die_after_paying(shop, id);
    return continue_refund(shop, id, 88);
  });
  test("Two runs overlap, and the order changes in between", (shop, id) => {
    decide(shop, id, eva, "approved", 16);
    const slow = continue_refund(shop, id, 16, { meanwhile: () => { continue_refund(shop, id, 16); change_order(shop); } });
    return `the slow run: ${slow}, ${shop.db.prepare("SELECT count(*) AS n FROM approvals").get().n} request in all`;
  });
  test("The payment for another order is refused", (shop, id) => {
    const other = ask(shop, { ...request, order_id: 1108 }, 0);
    shop.broken.add("refund:1108");
    for (const each of [other, id]) decide(shop, each, eva, "approved", 16);
    return `a person hears: ${every_hour(shop, 16).join()}`;
  });
  test("Kim, who may not approve, approves", (shop, id) => {
    const answer = decide(shop, id, kim, "approved", 16);
    continue_refund(shop, id, 16);
    return `Kim sees: ${answer}`;
  });
  test("Eva approves a request that Eva made", (shop, id) => {
    shop.db.prepare("UPDATE approvals SET asked_by = 'Eva'").run();
    const answer = decide(shop, id, eva, "approved", 16);
    continue_refund(shop, id, 16);
    return `Eva sees: ${answer}`;
  });
  test("Nobody answers for 48 hours, then Eva approves", (shop, id) => {
    const tell = every_hour(shop, 48);
    decide(shop, id, eva, "approved", 49);
    continue_refund(shop, id, 49);
    return `a person hears: ${tell.join()}, and a new request ${ask(shop, request, 50) === id ? "is blocked" : "can be made"}`;
  });
  test("The customer asks again while the request is open", (shop, id) => (ask(shop, request, 5) === id ? "the second request is the same one" : "a new request"));
}
