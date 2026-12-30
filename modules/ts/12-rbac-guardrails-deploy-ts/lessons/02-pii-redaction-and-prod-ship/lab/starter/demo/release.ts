/**
 * Release day: people ask questions all the time, and we replace both copies of Atlas. Who doesn't get an answer?
 * Everything runs in this process: the copies, a small balancer in front of them, and the people.  npm run release
 */
import { once } from "node:events";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";
import { Briefs } from "../src/briefs.ts";
import { openDatabase } from "../src/db/open.ts";
import { savedEmbed } from "../src/embed.ts";
import type { RequestRecord } from "../src/envelope.ts";
import { reasonOf } from "../src/errors.ts";
import { leave, type Gate } from "../src/leave.ts";
import { libraryIn } from "../src/library.ts";
import { noLimit } from "../src/limit.ts";
import { savedModel, slowly } from "../src/models.ts";
import { savedReporters } from "../src/report-models.ts";
import { Reports } from "../src/reports.ts";
import { savedScore } from "../src/rerank.ts";
import { placeOf, ROLLOUT } from "../src/rollout.ts";
import { fillLibrary } from "../src/seed.ts";
import { createApp } from "../src/server.ts";
import { work } from "../src/worker.ts";

const { db, steps, close } = await openDatabase(), records: RequestRecord[] = [], QUESTION = "What do our customers say about delivery?";
await fillLibrary(db);
const reports = new Reports(db, steps), log = (record: RequestRecord) => void records.push(record);

type Copy = { port: number; ready: boolean; end: (kindly: boolean) => Promise<void> };
async function startCopy(): Promise<Copy> {
  const gate: Gate = { open: true }, stop = new AbortController();
  const deps = { library: libraryIn(db, savedEmbed(), savedScore()), limit: noLimit, askModel: slowly(savedModel(), 400), ...savedReporters(), reports, briefs: new Briefs(db), sendMail: async () => {}, window: 20_000, today: () => "2026-12-30", gate } as unknown as Parameters<typeof createApp>[0];
  const server = createApp(deps, log).listen(0, "127.0.0.1"), workers = [work(deps, log, stop.signal, { pollMs: 50 })];
  await once(server, "listening");
  return {
    port: (server.address() as AddressInfo).port, ready: false,
    end: async (kindly) => {
      if (kindly) return leave({ gate, servers: [server], stop, workers, noticeMs: 500, lastMs: 5_000 }); // our balancer looks ten times a second
      server.close();
      server.closeAllConnections(); // what everybody sees when the process is gone
      stop.abort();
    },
  };
}

/** Takes turns between the copies that said "ready" the last time it looked. */
async function balancer(copies: Copy[]) {
  let turn = 0;
  const look = setInterval(() => { for (const one of copies) void fetch(`http://127.0.0.1:${one.port}/ready`).then((r) => { one.ready = r.ok; }, () => { one.ready = false; }); }, 100);
  const server = http.createServer((request, response) => {
    const open = copies.filter((one) => one.ready), one = open[turn++ % open.length];
    if (!one) return void response.writeHead(503).end();
    const onward = http.request({ port: one.port, method: request.method, path: request.url, headers: { ...request.headers, host: "127.0.0.1" } }, (answer) => { response.writeHead(answer.statusCode!, answer.headers); answer.pipe(response); answer.on("error", () => response.destroy()); });
    onward.on("error", () => (response.headersSent ? response.destroy() : response.writeHead(502).end()));
    request.pipe(onward);
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, stop: () => { clearInterval(look); server.close(); server.closeAllConnections(); } };
}

async function release(kindly: boolean) {
  const copies = [await startCopy(), await startCopy()], { url, stop } = await balancer(copies), headers = { authorization: "Bearer demo-mia" };
  await sleep(300);
  let going = true, asked = 0, answered = 0;
  const person = async () => {
    while (going) {
      asked++;
      const ok = await fetch(`${url}/briefs`, { method: "POST", headers, body: JSON.stringify({ question: QUESTION }) }).then(async (r) => r.ok && (await r.json()).status === "done", () => false);
      if (ok) answered++;
      await sleep(50);
    }
  };
  const crowd = Array.from({ length: 12 }, person);
  await sleep(700);
  for (const old of [...copies]) {
    copies.push(await startCopy()); // first the new one, and only then the old one goes
    await sleep(300);
    await old.end(kindly);
    copies.splice(copies.indexOf(old), 1);
  }
  await sleep(700);
  going = false;
  await Promise.all(crowd);
  for (const one of copies) await one.end(true);
  stop();
  return { asked, answered };
}

console.log("Both copies are replaced, one after the other, while 12 people keep asking:");
for (const kindly of [false, true]) {
  const { asked, answered } = await release(kindly);
  console.log(`  ${kindly ? "leave() first " : "stopped at once"}  ${String(asked - answered).padStart(3)} of ${asked} got no answer`);
}

console.log("\nThe same error in the record:");
try { JSON.parse("Dear Quentin Zyx, 77 Nowhere Crescent"); } catch (error) { console.log(`  its message    ${(error as Error).message}\n  reasonOf()     ${reasonOf(error)}`); }

const all = Array.from({ length: 2_000 }, (_, i) => placeOf(ROLLOUT, { id: `person-${i}` }));
console.log(`\nWith 2,000 people: ${[5, 25, 100].map((percent) => `${all.filter((place) => place < percent).length} at ${percent}%`).join(", ")}`);
await close();
process.exit(0);
