#!/usr/bin/env node
/**
 * Writes to ten customers whose lamp came from the bad batch. crash.mjs starts this file, kills it and starts it again.
 * Usage: node job.mjs <way> <database file> <service URL>
 * CRASH=7:sent kills the process with SIGKILL at customer 7, right after the mail was sent.
 * HOURS_LATER=72 moves the job's clock, to test a start on Monday after a crash on Friday.
 */
import { DatabaseSync } from "node:sqlite";

const [way, file, service] = process.argv.slice(2);
const [crash_customer, crash_moment] = (process.env.CRASH ?? "").split(":");
const HOUR = 3_600_000;
const now = () => Date.now() + Number(process.env.HOURS_LATER ?? 0) * HOUR;
const customers = Array.from({ length: 10 }, (_, i) => ({ id: i + 1, order: 1101 + i }));

const die = () => process.kill(process.pid, "SIGKILL");
const crashes = (customer, moment) => customer.id === Number(crash_customer) && moment === crash_moment;
const crash_here = (customer, moment) => {
  if (crashes(customer, moment)) die();
};

async function post(path, body, headers = {}) {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(service + path, { method: "POST", body: JSON.stringify(body), headers });
    if (response.ok) return response.json();
    const { error } = await response.json();
    // The first request is still running. The same request again is safe.
    if (error !== "concurrent_idempotent_requests" || attempt === 50) throw new Error(`${response.status} ${error}`);
    await new Promise((resume) => setTimeout(resume, 50));
  }
}
async function write_mail({ id, order }) {
  const { text } = await post("/model", { order });
  if (!text) throw new Error("The model wrote nothing"); // a saved bad letter would come back on every start
  return { to: id, subject: `Your lamp, order ${order}`, text };
}
const send = (customer, mail, key) => {
  if (crashes(customer, "sending")) setTimeout(die, 100); // the service needs longer than this
  return post("/mail", mail, key ? { "Idempotency-Key": key } : {});
};
const key_for = ({ order }) => `recall-rtm2/${order}`;

const db = new DatabaseSync(file);
db.exec("CREATE TABLE IF NOT EXISTS mails (order_id INTEGER PRIMARY KEY, mail TEXT NOT NULL, saved_at INTEGER NOT NULL, sent INTEGER NOT NULL DEFAULT 0)");
const load = ({ order }) => db.prepare("SELECT mail, saved_at, sent FROM mails WHERE order_id = ?").get(order);
const save = ({ order }, mail, sent) => db.prepare("INSERT INTO mails (order_id, mail, saved_at, sent) VALUES (?, ?, ?, ?)").run(order, JSON.stringify(mail), now(), sent);
const save_sent = ({ order }) => db.prepare("UPDATE mails SET sent = 1 WHERE order_id = ?").run(order);

/** Writes and sends in one go, and calls `done` at the end. */
async function write_and_send(customer, key, done) {
  crash_here(customer, "start");
  const mail = await write_mail(customer);
  crash_here(customer, "written");
  await send(customer, mail, key);
  crash_here(customer, "sent");
  done(mail);
}

const ways = {
  /** Remembers nothing. */
  nothing: (customer) => write_and_send(customer, undefined, () => {}),
  /** Saves each customer when they are done. */
  after: async (customer) => load(customer) ?? write_and_send(customer, undefined, (mail) => save(customer, mail, 1)),
  /** The same, and sends a key with the mail. */
  after_with_key: async (customer) => load(customer) ?? write_and_send(customer, key_for(customer), (mail) => save(customer, mail, 1)),
  /** Saves the whole mail before it is sent, and sends a key with it. */
  async each_step_with_key(customer) {
    let row = load(customer);
    if (row?.sent) return;
    crash_here(customer, "start");
    if (!row) {
      const mail = await write_mail(customer);
      crash_here(customer, "written");
      save(customer, mail, 0);
      row = load(customer);
    }
    crash_here(customer, "saved");
    if (now() - row.saved_at > 24 * HOUR) {
      console.log(`ask a person about customer ${customer.id}`); // the service may have forgotten the key
      return;
    }
    await send(customer, JSON.parse(row.mail), key_for(customer));
    crash_here(customer, "sent");
    save_sent(customer);
  },
};

for (const customer of customers) await ways[way](customer);
db.close();
