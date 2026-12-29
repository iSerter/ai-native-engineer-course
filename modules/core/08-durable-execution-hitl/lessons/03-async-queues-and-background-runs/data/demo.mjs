#!/usr/bin/env node
/**
 * The same job inside a web request, and behind a queue.
 * Run: node data/demo.mjs (Node 22.13 or newer, about 20 seconds, nothing to install, no model needed)
 *
 * The model, the mail service and the gateway are stand-ins. Everything runs ten times faster than in
 * the lesson: a letter takes 0.35 s instead of 3.5 s, and the gateway gives up after 3 s instead of 30 s.
 */
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { add_job, job_status, open_db, set_aside, start_again, write_letters } from "./queue.mjs";

const LETTER_MS = 350, GATEWAY_MS = 3000;
const sleep = (ms) => new Promise((resume) => setTimeout(resume, ms));
const seconds = (since) => ((Date.now() - since) / 100).toFixed(1); // ten times slower again, as in the lesson

const listen = async (handler) => {
  const server = createServer(handler);
  await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => { server.closeAllConnections(); server.close(); } };
};
const read = async (request) => { let text = ""; for await (const chunk of request) text += chunk; return text; };
const reply = (response, status, value) => response.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(value));

async function play(run) {
  const folder = mkdtempSync(join(tmpdir(), "queue-"));
  const file = join(folder, "jobs.db");
  const db = open_db(file);
  const world = { letters: 0, mails: 0, keys: new Map() };
  const service = await listen(async (request, response) => {
    const text = await read(request);
    if (request.url === "/model") {
      if (JSON.parse(text).order === world.hang) {
        world.hang = undefined;
        return; // never answers
      }
      world.letters++;
      await sleep(LETTER_MS);
      return reply(response, 200, { text: `Letter ${world.letters}` });
    }
    if (JSON.parse(text).to === world.refuse) return reply(response, 422, {});
    const key = request.headers["idempotency-key"];
    if (world.keys.has(key)) return reply(response, world.keys.get(key) === text ? 200 : 409, {});
    world.keys.set(key, text);
    world.mails++;
    return reply(response, 200, {});
  });
  const web = await listen(async (request, response) => {
    await read(request);
    try {
      if (request.url === "/letters-now") {
        await write_letters(db, service.url);
        return reply(response, 200, { sent: 10 });
      }
      if (request.method === "POST") return reply(response, 202, { job: add_job(db, "recall-rtm2") });
      return reply(response, 200, job_status(db, Number(request.url.split("/").at(-1))));
    } catch (error) {
      return reply(response, 500, { error: error.message });
    }
  });
  /** What the browser sees: the gateway in front of the web server gives up after a while. */
  const browser = async (method, path) => {
    const began = Date.now();
    try {
      const response = await fetch(web.url + path, { method, signal: AbortSignal.timeout(GATEWAY_MS) });
      return { status: response.status, body: await response.json(), took: seconds(began) };
    } catch {
      return { status: 504, body: {}, took: seconds(began) };
    }
  };
  const children = new Set();
  let stopping = false;
  /** Starts a worker, and a new one whenever it dies, as a server does. */
  const start_worker = (name, crash = [], n = 1) => {
    const child = spawn(process.execPath, ["--no-warnings", join(import.meta.dirname, "queue.mjs"), `${name}-${n}`, file, service.url], { env: { ...process.env, CRASH: crash[n - 1] ?? "" }, stdio: ["ignore", "ignore", "inherit"] });
    children.add(child);
    child.on("close", () => { children.delete(child); if (!stopping) start_worker(name, crash, n + 1); });
  };
  try {
    await run({ browser, start_worker, world, db });
  } finally {
    stopping = true;
    for (const child of children) child.kill("SIGKILL");
    await sleep(100);
    service.close();
    web.close();
    db.close();
    rmSync(folder, { recursive: true });
  }
}

async function watch(browser, job) {
  const began = Date.now(), seen = [];
  for (;;) {
    const { body } = await browser("GET", `/jobs/${job}`);
    seen.push(`${seconds(began)} s: ${body.status}, ${body.sent} of ${body.of}${body.for_a_person ? `, ${body.for_a_person} for a person` : ""}`);
    if (body.status === "done" || body.status === "failed") return { seen, body };
    await sleep(500);
  }
}

const outcome = (world) => `in the end: ${world.mails} mails sent, ${world.letters} letters written`;
const queued = (title, act) => async (say) => {
  say(title);
  await play(async (tools) => {
    const { browser, world } = tools;
    const add = async () => (await browser("POST", "/letters")).body.job;
    await act({ ...tools, add, say });
    say(`   ${outcome(world)}`);
  });
};

const parts = [
  async (say) => {
    say("1. Inside the web request");
    await play(async ({ browser, world, db }) => {
      const first = await browser("POST", "/letters-now");
      say(`   first click: ${first.status} after ${first.took} s, ${job_status_sent(db)} letters sent`);
      const second = await browser("POST", "/letters-now");
      await sleep(1500);
      say(`   second click: ${second.status} after ${second.took} s ${second.body.error ?? ""}`);
      say(`   ${outcome(world)}`);
    });
  },
  queued("2. Behind a queue, and a second click", async ({ browser, start_worker, say }) => {
    start_worker("a"); start_worker("b");
    await sleep(300);
    const first = await browser("POST", "/letters"), second = await browser("POST", "/letters");
    say(`   first click: ${first.status}, job ${first.body.job}, after ${first.took} s; second click: ${second.status}, job ${second.body.job}`);
    for (const line of (await watch(browser, first.body.job)).seen) say(`   ${line}`);
  }),
  queued("3. The worker dies at customer 7", async ({ browser, start_worker, add, say }) => {
    start_worker("a", ["7"]);
    await sleep(300);
    const job = await add();
    await sleep(500);
    start_worker("b");
    for (const line of (await watch(browser, job)).seen) say(`   ${line}`);
  }),
  queued("4. Every worker dies at customer 7, then a person sets customer 7 aside", async ({ browser, start_worker, world, db, add, say }) => {
    start_worker("a", Array(20).fill("7"));
    await sleep(300);
    const job = await add();
    say(`   ${(await watch(browser, job)).seen.at(-1)}, ${world.mails} mails sent`);
    set_aside(db, 1107);
    start_again(db, job);
    say(`   ${(await watch(browser, job)).seen.at(-1)}`);
  }),
  queued("5. The model never answers for customer 3, once", async ({ browser, start_worker, world, add, say }) => {
    world.hang = 1103;
    start_worker("a"); start_worker("b");
    await sleep(300);
    say(`   ${(await watch(browser, await add())).seen.at(-1)}`);
  }),
  queued("6. The mail service refuses the address of customer 4", async ({ browser, start_worker, world, add, say }) => {
    world.refuse = 4;
    start_worker("a");
    await sleep(300);
    say(`   ${(await watch(browser, await add())).seen.at(-1)}`);
  }),
  queued("7. Workers die at customers 3, 5 and 8, as in three deployments", async ({ browser, start_worker, add, say }) => {
    start_worker("a", ["3", "5", "8"]);
    await sleep(300);
    say(`   ${(await watch(browser, await add())).seen.at(-1)}`);
  }),
];

// They run at the same time, because they mostly wait. Each one has its own database and its own services.
const reports = await Promise.all(parts.map(async (part) => {
  const lines = [];
  await part((line) => lines.push(line));
  return lines.join("\n");
}));
console.log(reports.join("\n\n"));

function job_status_sent(db) {
  return db.prepare("SELECT count(*) AS n FROM mails WHERE status = 'sent'").get().n;
}
