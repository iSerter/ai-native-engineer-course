#!/usr/bin/env node
/**
 * A queue in one table, and the worker that empties it.
 * Usage: node queue.mjs <name> <database file> <service URL>    (demo.mjs starts it)
 * All times are ten times shorter than in the lesson.
 */
import { DatabaseSync } from "node:sqlite";

export const LEASE_MS = 1500; // a worker that says nothing for this long is treated as dead
export const CALL_MS = 1000; // a call that takes longer than this is an error, so a hanging call can't hold the job
export const MAX_ATTEMPTS = 3; // in a row, without a saved step
const KEY_LIVES_MS = 24 * 3_600_000;
export const customers = Array.from({ length: 10 }, (_, i) => ({ id: i + 1, order: 1101 + i }));
const sleep = (ms) => new Promise((resume) => setTimeout(resume, ms));

export function open_db(file) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS jobs (
      id          INTEGER PRIMARY KEY,
      name        TEXT NOT NULL UNIQUE,             -- the same click twice is the same job
      status      TEXT NOT NULL DEFAULT 'waiting',  -- running, done, failed
      worker      TEXT,
      lease_until INTEGER,
      attempts    INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS mails (
      order_id INTEGER PRIMARY KEY,
      mail     TEXT NOT NULL,
      saved_at INTEGER NOT NULL,
      status   TEXT NOT NULL DEFAULT 'saved'        -- sent, or for a person
    );
  `);
  return db;
}

/** What the web request does. It is finished in milliseconds. */
export function add_job(db, name) {
  db.prepare("INSERT INTO jobs (name) VALUES (?) ON CONFLICT DO NOTHING").run(name);
  return db.prepare("SELECT id FROM jobs WHERE name = ?").get(name).id;
}
export function job_status(db, id) {
  const { status, attempts } = db.prepare("SELECT status, attempts FROM jobs WHERE id = ?").get(id);
  const count = (what) => db.prepare("SELECT count(*) AS n FROM mails WHERE status = ?").get(what).n;
  return { status, sent: count("sent"), for_a_person: count("for a person"), of: customers.length, attempts };
}
/** What a person does with a failed job: take the customer out who breaks it, and start it again. */
export function set_aside(db, order) {
  db.prepare("UPDATE mails SET status = 'for a person' WHERE order_id = ?").run(order);
}
export function start_again(db, id) {
  db.prepare("UPDATE jobs SET status = 'waiting', attempts = 0 WHERE id = ? AND status = 'failed'").run(id);
}

/** One statement, so two workers can't take the same job. A job whose worker went silent can be taken again. */
export function take_job(db, worker, now = Date.now()) {
  db.prepare("UPDATE jobs SET status = 'failed' WHERE status = 'running' AND lease_until < ? AND attempts >= ?").run(now, MAX_ATTEMPTS);
  return db.prepare(`
    UPDATE jobs SET status = 'running', worker = ?, lease_until = ?, attempts = attempts + 1
    WHERE id = (SELECT id FROM jobs WHERE status = 'waiting' OR (status = 'running' AND lease_until < ?) ORDER BY id LIMIT 1)
    RETURNING id`).get(worker, now + LEASE_MS, now);
}

/** The job from lesson 1: save each step, and send with a key. */
export async function write_letters(db, service, { still_mine = () => true, step_saved = () => {} } = {}) {
  const post = (path, body, headers = {}) =>
    fetch(service + path, { method: "POST", body: JSON.stringify(body), headers, signal: AbortSignal.timeout(CALL_MS) });
  const load = ({ order }) => db.prepare("SELECT mail, saved_at, status FROM mails WHERE order_id = ?").get(order);
  const mark = ({ order }, status) => {
    db.prepare("UPDATE mails SET status = ? WHERE order_id = ?").run(status, order);
    step_saved();
  };
  for (const customer of customers) {
    if (!still_mine()) return false;
    let row = load(customer);
    if (row && row.status !== "saved") continue;
    if (!row) {
      const response = await post("/model", { order: customer.order });
      if (!response.ok) throw new Error(`the model answered ${response.status}`);
      const { text } = await response.json();
      db.prepare("INSERT INTO mails (order_id, mail, saved_at) VALUES (?, ?, ?)").run(customer.order, JSON.stringify({ to: customer.id, text }), Date.now());
      step_saved();
      row = load(customer);
    }
    if (Date.now() - row.saved_at > KEY_LIVES_MS) {
      mark(customer, "for a person"); // the mail service may have forgotten the key
      continue;
    }
    const response = await post("/mail", JSON.parse(row.mail), { "Idempotency-Key": `recall-rtm2/${customer.order}` });
    if (response.status === 422) {
      mark(customer, "for a person"); // a bad address mustn't stop the others
      continue;
    }
    if (!response.ok) throw new Error(`the mail service answered ${response.status}`);
    if (process.env.CRASH === String(customer.id)) process.kill(process.pid, "SIGKILL");
    mark(customer, "sent");
  }
  return true;
}

if (process.argv[1] === import.meta.filename) {
  const [name, file, service] = process.argv.slice(2);
  const db = open_db(file);
  for (;;) {
    const job = take_job(db, name);
    if (!job) {
      await sleep(50);
      continue;
    }
    let mine = true;
    const renew = setInterval(() => {
      mine = db.prepare("UPDATE jobs SET lease_until = ? WHERE id = ? AND worker = ? AND status = 'running'").run(Date.now() + LEASE_MS, job.id, name).changes === 1;
    }, LEASE_MS / 3);
    try {
      const step_saved = () => db.prepare("UPDATE jobs SET attempts = 0 WHERE id = ? AND worker = ?").run(job.id, name);
      const finished = await write_letters(db, service, { still_mine: () => mine, step_saved });
      if (finished) db.prepare("UPDATE jobs SET status = 'done' WHERE id = ? AND worker = ?").run(job.id, name);
    } catch (error) {
      console.error(`${name}: ${error.message}`); // the lease runs out, and the job is taken again
    } finally {
      clearInterval(renew);
    }
  }
}
