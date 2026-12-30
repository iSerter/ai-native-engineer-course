/** What we may write down, how a copy leaves, and who gets the new prompt. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { readdirSync, readFileSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, beforeEach, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { eq, sql } from "drizzle-orm";
import { Briefs } from "../src/briefs.ts";
import { cacheIn } from "../src/cache.ts";
import { documents, people, type Person } from "../src/data.ts";
import { onlyAdds } from "../src/db/only-adds.ts";
import { openDatabase } from "../src/db/open.ts";
import { reports as table } from "../src/db/schema.ts";
import { Connections } from "../src/connections.ts";
import { Drafts } from "../src/drafts.ts";
import type { RequestRecord } from "../src/envelope.ts";
import { Known, reasonOf } from "../src/errors.ts";
import { leave, type Gate } from "../src/leave.ts";
import { libraryOf } from "../src/library.ts";
import { mailerAt, type SendMail } from "../src/mail.ts";
import { startOthers } from "../src/others.ts";
import { noLimit } from "../src/limit.ts";
import { CURRENT, NEXT, type AskModel } from "../src/model.ts";
import { Reports } from "../src/reports.ts";
import { placeOf, promptIn, ROLLOUT, setPercent } from "../src/rollout.ts";
import { createApp } from "../src/server.ts";
import { trackerAt } from "../src/tracker.ts";
import { work } from "../src/worker.ts";

const { db, steps, close } = await openDatabase(), [mia, omar] = people as [Person, Person];
after(close);
beforeEach(() => db.delete(table));

const point = { claim: "Many were late", document: "D1", quote: "41 of 180 messages" };
type Given = { askModel?: AskModel; sendMail?: SendMail; gate?: Gate; dbAnswers?: () => Promise<boolean>; deadlineMs?: number };
/** A copy of Atlas with one worker. Its records are what we write down. */
async function copy({ askModel = async () => ({ points: [point], missing: [] }), sendMail = async () => {}, gate, dbAnswers, deadlineMs = 4000 }: Given = {}) {
  const records: RequestRecord[] = [], stop = new AbortController(), calls: string[] = [];
  const deps = { library: libraryOf(documents), limit: noLimit, window: 20_000, today: () => "2026-12-30", cache: cacheIn(db, randomUUID()), promptOf: promptIn(db), reports: new Reports(db, steps), briefs: new Briefs(db), drafts: new Drafts(db), gate, dbAnswers,
    plan: async () => { calls.push("plan"); return ["parcels"]; }, askModel, write: async () => { calls.push("write"); return "Many were late [D1]."; }, criticize: async () => [], sendMail };
  const server = createApp(deps as unknown as Parameters<typeof createApp>[0], (record) => records.push(record), deadlineMs).listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`, headers = { authorization: "Bearer demo-mia" };
  const post = (path: string, body: object) => fetch(url + path, { method: "POST", headers, body: JSON.stringify(body) });
  const startWorker = () => work(deps, (record) => records.push(record), stop.signal, { pollMs: 10, deadlineMs: 10_000 });
  after(() => { stop.abort(); server.close(); server.closeAllConnections(); });
  return { deps, calls, records, server, stop, url, post, startWorker };
}

// ── What we write down ──
/** A person who exists nowhere else. So wherever we find these words, they have come from this test. */
const PLANTED = "Quentin Zyx, 77 Nowhere Crescent, zyx@nowhere.example", RARE = /zyx|nowhere|quentin/i;
class SdkHttpError extends Error { status = 500; }
/** Errors with the words of other people, as real ones have them. */
const LOUD: [string, () => unknown][] = [
  ["JSON.parse quotes the text", () => JSON.parse(PLANTED)],
  ["a library repeats the error page", () => { throw new SdkHttpError(`Error POSTing to endpoint: ${PLANTED}`); }],
  ["several lines, and one that looks like code", () => { throw new Error(`Sorry\n    at ${PLANTED} (${new URL("../", import.meta.url).href}src/zyx.ts:7:1)\n`); }],
  ["the real reason is in the cause", () => { throw new TypeError("fetch failed", { cause: Object.assign(new Error(PLANTED), { code: "ECONNREFUSED" }) }); }],
  ["the code is no code", () => { throw Object.assign(new Error("no"), { code: PLANTED }); }],
  ["no error at all", () => { throw PLANTED; }],
];

test("TODO 1: whatever an error says, the reason has none of it", () => {
  for (const [name, fail] of LOUD) {
    let reason = "";
    try { fail(); } catch (error) { reason = reasonOf(error); }
    assert(reason.length > 0, name);
    assert.doesNotMatch(reason, RARE, name);
  }
});

test("TODO 1: the reason says what kind of error it is, its code, and where it happened in our code", () => {
  const reasons = LOUD.slice(0, 4).map(([, fail]) => { try { fail(); return ""; } catch (error) { return reasonOf(error); } });
  assert.match(reasons[0]!, /^SyntaxError in test\/release\.test\.ts:\d+$/);
  assert.match(reasons[1]!, /^SdkHttpError in test\/release\.test\.ts:\d+$/);
  assert.match(reasons[3]!, /^TypeError ECONNREFUSED in test\/release\.test\.ts:\d+$/);
  assert.equal(reasonOf(new Known("mail: 503")), "mail: 503", "we have written this one ourselves");
});

test("TODO 1: odd errors have a reason too", () => {
  for (const message of ["", "a", ":", "src", "test"]) assert.match(reasonOf(new Error(message)), /^Error in test\/release\.test\.ts:\d+$/, `"${message}"`);
  assert.equal(reasonOf(Object.assign(new Error("no"), { stack: { a: 1 } })), "Error");
  for (const code of ["QUENTIN_ZYX", "31612345678", "ZYX", "QUENT"]) assert.match(reasonOf(Object.assign(new Error("no"), { code })), /^Error in /, code);
  for (const code of ["ECONNREFUSED", "ERR_INVALID_URL", "UND_ERR_SOCKET", "42P01", "57014"]) assert.match(reasonOf(Object.assign(new Error("no"), { code })), new RegExp(`^Error ${code} in `));
});

/** Where the words of a person may be: in what they asked for, and in what we made from it. If they ask us to delete it, these are the places. */
const MAY_HAVE_TEXT = ["brief_versions.points", "briefs.question", "briefs.result", "checkpoint_blobs.blob", "checkpoint_writes.blob", "drafts.title", "readings.reading", "reports.asks", "reports.request", "reports.result"];
/** Looks into every column of every table, also into the ones that LangGraph has made. */
async function columnsWith(rare: RegExp): Promise<string[]> {
  const { rows } = await db.execute<{ s: string; t: string; c: string }>(sql`SELECT table_schema s, table_name t, column_name c FROM information_schema.columns WHERE table_schema IN ('public', 'steps') AND table_name NOT LIKE '%migrations'`), found: string[] = [];
  assert(rows.length > 40);
  for (const { s, t, c } of rows) {
    const { rows: texts } = await db.execute<{ v: string | null }>(sql`SELECT ${sql.identifier(c)}::text v FROM ${sql.identifier(s)}.${sql.identifier(t)}`);
    if (texts.some(({ v }) => rare.test(v ?? "") || rare.test(Buffer.from((v ?? "").replace(/^\\x/, ""), "hex").toString()))) found.push(`${t}.${c}`);
  }
  return found;
}
test("TODO 1: a planted customer is in no record and on no console, and only in the columns that we know", async () => {
  const written: string[] = [], found = new Set<string>(), log = console.log;
  console.log = (...line) => void written.push(line.join(" "));
  try {
    const question = `What do our customers say about delivery to ${PLANTED}?`;
    for (const [name, fail] of LOUD) {
      const broken = await copy({ askModel: async () => fail() });
      await broken.post("/briefs", { question });
      Object.assign(broken.deps, { library: { search: async () => fail(), find: async () => fail() } });
      assert.equal((await broken.post("/briefs", { question })).status, 500, name);
      await broken.post("/reports", { question });
      broken.deps.reports.take = async () => fail() as never; // the queue fails too
      void broken.startWorker();
      await sleep(30);
      broken.stop.abort();
      written.push(JSON.stringify(broken.records));
      assert(broken.records.length >= 3, name);
    }
    // Now everything works, and everything repeats the name: the model, the planner, the writer, and the task. The mail service and the tracker are the ones of `npm start`.
    const others = await startOthers({ log: console.log });
    after(others.stop);
    const connections = new Connections(db, others.client), token = await others.signIn.tokenFor({ app: "atlas", person: "mia", server: others.client.server.href, scope: "tasks:read tasks:create" });
    await connections.providerFor(mia).saveTokens({ access_token: token, token_type: "Bearer" });
    const good = await copy({ askModel: async () => ({ points: [{ ...point, claim: "Quentin Zyx was late" }], missing: ["the address of Quentin Zyx"] }), sendMail: mailerAt(others.mailUrl) });
    let step = 0;
    Object.assign(good.deps, { plan: async () => ["Was Quentin Zyx late?"], write: async () => "Quentin Zyx was late [D1].", connections, tracker: trackerAt(others.client.server, connections),
      nextStep: async () => (step++ > 0 ? { text: "", calls: [] } : { text: "", calls: [{ id: "1", name: "draft_task", args: { title: "Call Quentin Zyx", document: "D1", quote: point.quote } }] }) });
    assert.equal((await good.post("/briefs", { question })).status, 200);
    assert.equal((await good.post("/tasks", { request: question })).status, 200);
    const [draft] = await good.deps.drafts.list(mia);
    assert.equal((await good.post(`/drafts/${draft!.id}/confirm`, {})).status, 200);
    void good.startWorker();
    const { id } = (await good.post("/reports", { question, to: "omar" }).then(async (r) => ({ id: r.headers.get("location")!.split("/").at(-1)! })));
    const until = async (status: string) => { for (let i = 0; i < 200; i++, await sleep(20)) { const [row] = await db.select().from(table).where(eq(table.id, id)); if (row!.status === status) return row!; } throw new Error(`never ${status}`); };
    const { asks } = await until("waiting");
    for (const one of await columnsWith(RARE)) found.add(one); // the steps are only there while somebody has to answer
    await good.post(`/reports/${id}/answer`, { question: asks!.id, answer: "send" });
    await until("finished");
    for (const one of await columnsWith(RARE)) found.add(one);
    assert(RARE.test(others.mail.sent[0]!.subject) && others.tracker.tasks.some((one) => RARE.test(one.title)), "both have really got the name");
    written.push(JSON.stringify(good.records));
  } finally { console.log = log; }
  assert(written.length > 10);
  assert.deepEqual(written.filter((one) => RARE.test(one)).map((one) => one.slice(0, 300)), []);
  assert.deepEqual([...found].sort(), MAY_HAVE_TEXT);
});

// ── How a copy leaves ──
const status = async (url: string) => fetch(url).then((r) => r.status, () => 0);
test("ready: only with a database, and not while it is leaving. The process is healthy all the time", async () => {
  const gate: Gate = { open: true };
  let dbAnswers = async () => true;
  const { url, records } = await copy({ gate, dbAnswers: () => dbAnswers() }), both = async () => [await status(`${url}/ready`), await status(`${url}/health`)];
  assert.deepEqual(await both(), [200, 200]);
  dbAnswers = async () => { throw new Error("no database"); };
  assert.deepEqual(await both(), [503, 200]);
  dbAnswers = () => new Promise(() => {});
  assert.deepEqual(await both(), [503, 200]);
  dbAnswers = async () => true;
  gate.open = false;
  assert.deepEqual([await both(), records.length], [[503, 200], 0]);
});

test("TODO 2: first it says so, then it still answers, and then it lets the last ones finish", async () => {
  const gate: Gate = { open: true }, { server, stop, url, post } = await copy({ gate, askModel: async () => { await sleep(500); return { points: [point], missing: [] }; } });
  let left = false;
  const started = performance.now();
  const leaving = leave({ gate, servers: [server], stop, workers: [], noticeMs: 300, lastMs: 3000 }).then(() => { left = true; });
  await sleep(50);
  assert.deepEqual([await status(`${url}/ready`), stop.signal.aborted, left], [503, true, false]);
  const late = post("/briefs", { question: "Late, but in time" }); // the balancer hasn't seen it yet
  await sleep(350);
  assert.deepEqual([await status(`${url}/health`), left], [0, false], "nobody new gets in, and somebody is still waiting");
  assert.equal((await late).status, 200);
  await leaving;
  assert(performance.now() - started < 1500, "after the last answer, it doesn't wait any more");
});

test("TODO 2: a connection that never ends can't hold it for ever", async () => {
  const gate: Gate = { open: true }, server = http.createServer((_, response) => void response.write("still here")).listen(0, "127.0.0.1");
  await once(server, "listening");
  const response = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}`), started = performance.now();
  await leave({ gate, servers: [server], stop: new AbortController(), workers: [new Promise(() => {})], noticeMs: 0, lastMs: 200 });
  const ms = performance.now() - started;
  assert(ms >= 190 && ms < 1500, `${ms} ms`);
  await assert.rejects(response.text());
});

test("TODO 2: a report that is running goes back into the queue, and the next copy goes on with it", async () => {
  let asked = 0;
  const hangs: AskModel = async (_question, _documents, signal) => { asked++; await sleep(60_000, undefined, { signal }); return null; };
  const old = await copy({ askModel: hangs }), id = randomUUID();
  await new Reports(db, steps).open(id, mia, "Late parcels", "2026-12-30");
  const worker = old.startWorker();
  for (let i = 0; i < 200 && asked === 0; i++) await sleep(10);
  await leave({ gate: { open: true }, servers: [old.server], stop: old.stop, workers: [worker], noticeMs: 0, lastMs: 2000 });
  const [row] = await db.select().from(table).where(eq(table.id, id));
  assert.deepEqual([row!.status, row!.lease, row!.starts, old.records.at(-1)!.outcome], ["queued", null, 0, "handed back"]);
  const next = await copy();
  void next.startWorker();
  for (let i = 0; i < 200 && next.records.length === 0; i++) await sleep(10);
  assert.deepEqual([next.records[0]!.outcome, next.calls], ["done", ["write"]], "the plan is saved, so nobody pays for it twice");
});

test("a step that we leave in the middle isn't saved as finished, however slow the database is", async () => {
  /** The same store, but each query of the old copy takes a while, as if PostgreSQL ran on another computer. */
  const slowly = <T extends object>(store: T, names: string[], ms: number): T => Object.assign(Object.create(store) as T, Object.fromEntries(names.map((name) => [name, async (...given: unknown[]) => { await sleep(ms); return (store as Record<string, (...x: unknown[]) => unknown>)[name]!(...given); }])));
  for (const ms of [0, 2, 20]) for (const where of ["plan", "research"]) {
    const id = randomUUID(), old = await copy(), store = new Reports(db, slowly(steps, ["put", "putWrites", "getTuple"], ms));
    let busy = false;
    const hangs = async (signal: AbortSignal): Promise<never> => { busy = true; await sleep(60_000, undefined, { signal }); throw new Error("never"); };
    Object.assign(old.deps, { reports: slowly(store, ["spend", "release", "renew"], ms) }, where === "plan" ? { plan: (_request: string, signal: AbortSignal) => hangs(signal) } : { plan: async () => ["parcels", "returns"], askModel: async (question: string, _documents: unknown, signal: AbortSignal) => (question === "parcels" ? { points: [point], missing: [] } : hangs(signal)) });
    await new Reports(db, steps).open(id, mia, "Late parcels and returns", "2026-12-30");
    const worker = old.startWorker();
    for (let i = 0; i < 300 && !busy; i++) await sleep(10);
    await sleep(100);
    old.stop.abort();
    await worker;
    await sleep(100); // what the old copy still wanted to save
    const next = await copy();
    next.deps.plan = async () => ["parcels", "returns"];
    void next.startWorker();
    for (let i = 0; i < 300 && next.records.length === 0; i++) await sleep(10);
    const [row] = await db.select().from(table).where(eq(table.id, id)), result = row!.result as { status: string; text: string; parts: { status: string }[] };
    assert.deepEqual([old.records.at(-1)!.outcome, result.status, result.parts.map((one) => one.status), result.text], ["handed back", "done", ["found", "found"], "Many were late [D1]."], `${where}, ${ms} ms`);
    next.stop.abort();
  }
});

test("a report that belongs to another worker isn't handed back", async () => {
  const store = new Reports(db, steps), id = randomUUID();
  await store.open(id, mia, "Late parcels", "2026-12-30");
  await store.take("first");
  await db.update(table).set({ lease: "second" });
  assert.equal(await store.release(id, "first"), false);
  assert.equal((await db.select().from(table))[0]!.lease, "second");
});

// ── Who gets the new prompt ──
const crowd = Array.from({ length: 2_000 }, (_, i) => ({ id: `person-${i}` }));
test("TODO 3: everybody has a place, always the same one, and the places are spread evenly", () => {
  const places = crowd.map((one) => placeOf(ROLLOUT, one));
  assert(places.every((place) => Number.isInteger(place) && place >= 0 && place < 100));
  assert.deepEqual(crowd.map((one) => placeOf(ROLLOUT, one)), places);
  for (const percent of [5, 25, 50]) {
    const share = places.filter((place) => place < percent).length / 20;
    assert(Math.abs(share - percent) < 4, `${percent}% are ${share}%`);
  }
});
test("TODO 3: the next rollout begins with other people", () => {
  const first = crowd.filter((one) => placeOf(ROLLOUT, one) < 10), again = first.filter((one) => placeOf("another-rollout", one) < 10);
  assert(first.length > 100 && again.length < first.length / 3, `${again.length} of ${first.length}`);
});

test("TODO 3: the number decides at once who gets which prompt, and the record says so", async () => {
  const seen: (string | undefined)[] = [], place = placeOf(ROLLOUT, mia), { post, records } = await copy({ askModel: async (_question, _documents, _signal, _report, _onText, prompt) => { seen.push(prompt?.version); return { points: [point], missing: [] }; } });
  for (const percent of [0, place, place + 1, 100, 0]) {
    await setPercent(db, percent);
    await post("/briefs", { question: `Is it late at ${percent}, ${randomUUID()}?` });
  }
  const wanted = [CURRENT, CURRENT, NEXT, NEXT, CURRENT].map((one) => one.version);
  assert.deepEqual([seen, records.map((one) => one.version)], [wanted, wanted]);
  assert.notEqual(CURRENT.version, NEXT.version);
  assert.notEqual(CURRENT.instructions, NEXT.instructions);
});
test("the two prompts don't share answers", async () => {
  let asked = 0;
  const { post } = await copy({ askModel: async () => { asked++; return { points: [point], missing: [] }; } }), question = "Were they late?";
  for (const percent of [0, 0, 100, 100, 0]) {
    await setPercent(db, percent);
    assert.equal((await post("/briefs", { question })).status, 200);
  }
  assert.equal(asked, 2);
});
test("if we can't read the number, everybody gets the old prompt", async () => {
  await setPercent(db, 100);
  await db.execute(sql`ALTER TABLE settings RENAME TO away`);
  try { assert.equal((await promptIn(db)(omar)).version, CURRENT.version); } finally { await db.execute(sql`ALTER TABLE away RENAME TO settings`); await setPercent(db, 0); }
});

test("compare: the records of both versions, side by side", () => {
  const line = (version: string, outcome: string, total_ms: number, ms: object = { model: 1 }) => JSON.stringify({ version, outcome, total_ms, ms });
  const log = ["Atlas Workspace: http://127.0.0.1:4000", line(CURRENT.version, "done", 900), line(CURRENT.version, "done", 5, { context: 4 }), line(CURRENT.version, "done", 6, { context: 5 }), line(CURRENT.version, "TypeError in src/mail.ts:11", 950), line(NEXT.version, "nothing found", 700), line("other", "done", 1), '{"version":'];
  const out = spawnSync(process.execPath, [fileURLToPath(new URL("../demo/compare.ts", import.meta.url))], { input: log.join("\n"), encoding: "utf8" }).stdout.split("\n").map((one) => one.split(/\s+/).slice(2, 5).join());
  assert.deepEqual(out.slice(1, 3), ["4,1,900", "1,0,700"]);
});

// ── The database during a release ──
test("our migrations only add, so the old copy still works while the new one starts", () => {
  const folder = new URL("../drizzle/", import.meta.url);
  for (const file of readdirSync(folder).filter((one) => one.endsWith(".sql"))) assert.deepEqual(onlyAdds(readFileSync(new URL(file, folder), "utf8")), [], file);
});
test("a migration that the old copy can't live with is found", () => {
  for (const bad of ['ALTER TABLE "reports" DROP COLUMN "day"', 'ALTER TABLE "reports" RENAME COLUMN "day" TO "date"', 'DROP TABLE "usage"', 'ALTER TABLE "reports" ADD COLUMN "size" integer NOT NULL', 'ALTER TABLE "reports" ALTER COLUMN "day" SET NOT NULL', 'alter table reports alter column starts type text', 'ALTER TABLE "reports" ADD "size" integer NOT NULL', 'ALTER TABLE "reports" ADD CONSTRAINT "u" UNIQUE("person")', 'CREATE UNIQUE INDEX "u" ON "reports" ("person")', 'ALTER TABLE "reports" ADD COLUMN "x" text NOT NULL, ADD COLUMN "y" integer DEFAULT 1', 'ALTER TABLE "usage" SET SCHEMA "old"', 'DELETE FROM "reports"', 'UPDATE "reports" SET "status" = 1']) assert.equal(onlyAdds(`CREATE TABLE "x" ("id" text NOT NULL);\n--> statement-breakpoint\n${bad};`).length, 1, bad);
  assert.deepEqual(onlyAdds('ALTER TABLE "reports" ADD COLUMN "size" integer DEFAULT 0 NOT NULL;\n--> statement-breakpoint\nCREATE INDEX "a" ON "reports" ("day");'), []);
});
