#!/usr/bin/env node
/**
 * Kills a job after each of its steps and while a mail is being sent, starts it again, and counts what the customers got.
 * Run: node data/crash.mjs (Node 22.13 or newer, less than a minute, nothing to install, no model needed)
 *
 * The model and the mail service are stand-ins in this file. The model never writes the same letter twice.
 * The mail service follows Resend's documented rules for keys: the same key and mail sends nothing new,
 * the same key with another mail is a 409, and so is a key whose first request is still running.
 */
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

const job = join(import.meta.dirname, "job.mjs");
const sleep = (ms) => new Promise((resume) => setTimeout(resume, ms));

/** The outside world for one test: a model, a mail service, and what they saw. */
async function start_world(slow_customer) {
  const world = { letters: 0, mails: [], keys: new Map(), open: 0, still_running: 0 };
  const server = createServer(async (request, response) => {
    let text = "";
    for await (const chunk of request) text += chunk;
    const body = JSON.parse(text);
    const reply = (status, value) => response.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(value));
    if (request.url === "/model") return reply(200, { text: `Letter ${++world.letters} about order ${body.order}` });

    const key = request.headers["idempotency-key"];
    const seen = key && world.keys.get(key);
    if (seen && seen.text !== text) return reply(409, { error: "invalid_idempotent_request" });
    if (seen?.running) {
      world.still_running++;
      return reply(409, { error: "concurrent_idempotent_requests" });
    }
    if (seen) return reply(200, { ok: true });
    const entry = { text, running: true };
    if (key) world.keys.set(key, entry);
    world.open++;
    if (body.to === slow_customer) await sleep(400);
    world.mails.push(body);
    entry.running = false;
    world.open--;
    return reply(200, { ok: true });
  });
  await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
  return { world, url: `http://127.0.0.1:${server.address().port}`, stop: () => server.close() };
}

const run = (args, env = {}) => new Promise((done) => {
  const child = spawn(process.execPath, ["--no-warnings", job, ...args], { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...env } });
  let out = "", errors = "";
  child.stdout.on("data", (chunk) => (out += chunk));
  child.stderr.on("data", (chunk) => (errors += chunk));
  child.on("close", (code, signal) => done({ signal, out: out.trim(), error: code ? errors.match(/Error: (.*)/)?.[1] ?? "unknown" : undefined }));
});

/** Kills the job once, starts it again, and looks at the mails. */
export async function crash_once(way, customer, moment, hours_later = 0) {
  const folder = mkdtempSync(join(tmpdir(), "crash-"));
  const { world, url, stop } = await start_world(moment === "sending" ? customer : undefined);
  try {
    const args = [way, join(folder, "job.db"), url];
    const first = await run(args, { CRASH: `${customer}:${moment}` });
    if (first.signal !== "SIGKILL") throw new Error(`${way} wasn't killed at ${customer}:${moment}`);
    if (hours_later > 24) world.keys.clear(); // the service forgets keys after 24 hours
    const second = await run(args, { HOURS_LATER: String(hours_later) });
    while (world.open) await sleep(20);
    const got = Array.from({ length: 10 }, (_, i) => world.mails.filter(({ to }) => to === i + 1).length);
    return { ...world, mails: world.mails.length, twice: got.filter((n) => n > 1).length, none: got.filter((n) => n === 0).length, error: second.error, out: second.out };
  } finally {
    stop();
    rmSync(folder, { recursive: true });
  }
}

const MOMENTS = ["start", "written", "sending", "sent"];
const WAYS = { nothing: MOMENTS, after: MOMENTS, after_with_key: MOMENTS, each_step_with_key: ["start", "written", "saved", "sending", "sent"] };

if (process.argv[1] === import.meta.filename) {
  console.log("Killed at customer 7, after the mail was sent and before that was saved");
  for (const way of Object.keys(WAYS)) {
    const { mails, twice, none, letters, error } = await crash_once(way, 7, "sent");
    console.log(`  ${way.padEnd(19)} ${mails} mails, ${twice} customers got two, ${none} got none, ${letters} letters written${error ? `, stopped: ${error}` : ""}`);
  }

  console.log("\nKilled after each step and while sending, for every customer");
  for (const [way, moments] of Object.entries(WAYS)) {
    const todo = Array.from({ length: 10 }, (_, i) => moments.map((moment) => [i + 1, moment])).flat();
    const results = [];
    const worker = async () => { while (todo.length) results.push(await crash_once(way, ...todo.shift())); };
    await Promise.all(Array.from({ length: 4 }, worker));
    const good = results.filter((r) => r.twice === 0 && r.none === 0 && !r.error).length;
    const waited = results.filter((r) => r.still_running).length;
    console.log(`  ${way.padEnd(19)} everyone got exactly one mail in ${good} of ${results.length} runs${waited ? ` (${waited} had to wait for the first request)` : ""}`);
  }

  console.log("\nStarted again 72 hours later, when the service has forgotten the keys");
  for (const moment of ["saved", "sent"]) {
    const { twice, none, out } = await crash_once("each_step_with_key", 7, moment, 72);
    console.log(`  killed when the mail was ${moment}: ${twice} got two, ${none} got none; ${out}`);
  }
}
