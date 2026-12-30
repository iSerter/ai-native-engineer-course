import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, beforeEach, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { eq, sql } from "drizzle-orm";
import { documents, people } from "../src/data.ts";
import { openDatabase } from "../src/db/open.ts";
import { poolFor } from "../src/db/pool.ts";
import { reports as table } from "../src/db/schema.ts";
import { Envelope, type RequestRecord } from "../src/envelope.ts";
import { libraryOf } from "../src/library.ts";
import { continueReports, createReport, MAX_STARTS, runReport } from "../src/report.ts";
import { Reports } from "../src/reports.ts";
import { DailyLimit } from "../src/rules.ts";
import { PGlite } from "@electric-sql/pglite";

const { db, steps, close } = await openDatabase(), mia = people[0]!, omar = people[1]!, REQUEST = "Late parcels, lamps and wishes";
after(close);
beforeEach(() => db.delete(table));
const row = async (id: string) => (await db.select().from(table).where(eq(table.id, id)))[0]!;
const savedSteps = async (id: string) => (await db.execute<{ n: number }>(sql`SELECT (SELECT count(*) FROM steps.checkpoints WHERE thread_id = ${id})::int + (SELECT count(*) FROM steps.checkpoint_writes WHERE thread_id = ${id})::int + (SELECT count(*) FROM steps.checkpoint_blobs WHERE thread_id = ${id})::int AS n`)).rows[0]!.n;

/** A copy of the app. `hangs` is the model call at which it dies: nothing after it ever happens. All copies share one database. */
function copy(hangs = "", store = new Reports(db, steps)) {
  const calls: string[] = [], records: RequestRecord[] = [];
  const called = async <T>(name: string, value: T): Promise<T> => { calls.push(name); return name === hangs ? new Promise<never>(() => {}) : value; };
  const deps = {
    library: libraryOf(documents), limit: new DailyLimit(), window: 20_000, today: () => "2026-12-30", reports: store,
    plan: () => called("plan", ["parcels", "lamps", "wishes"]), askModel: (question: string) => called(question, { points: [{ claim: "Many were late", document: "D1", quote: "41 of 180 messages" }], missing: [] }),
    write: () => called("write", "Many were late [D1]."), criticize: () => called("criticize", []),
  };
  /** Begins a report, and dies when the call hangs. */
  const die = async (id: string) => {
    const opened = await store.open(id, mia, REQUEST), envelope = new Envelope(60_000, () => {});
    void runReport(deps, envelope, mia, opened).catch(() => {});
    for (let i = 0; i < 400 && !calls.includes(hangs); i++) await sleep(5);
    await sleep(50); // the steps before it are saved meanwhile
    envelope.end("dead");
    assert(calls.includes(hangs), `it never came to ${hangs}`);
  };
  const goOn = async () => continueReports(deps, await store.unfinished(), (record) => records.push(record), 2000);
  return { deps, calls, records, die, goOn };
}

test("TODO 1: a report goes on with the step at which the process died", async () => {
  for (const [hangs, again] of [["plan", ["plan", "parcels", "lamps", "wishes", "write", "criticize"]], ["lamps", ["lamps", "write", "criticize"]], ["write", ["write", "criticize"]], ["criticize", ["criticize"]]] as const) {
    await copy(hangs).die(`report-${hangs}`);
    const next = copy(), envelope = new Envelope(2000, () => {}), result = await runReport(next.deps, envelope, mia, await row(`report-${hangs}`));
    envelope.end("test");
    assert.deepEqual(next.calls, again, `it died at ${hangs}`);
    assert(result.status === "done");
    assert.deepEqual([result.text, result.parts.map((one) => one.status)], ["Many were late [D1].", ["found", "found", "found"]]);
  }
});

test("TODO 1: a report goes on when the process dies while a step is being saved", async () => {
  for (let dies = 1, died = true; died; dies++) {
    const id = `saving-${dies}`;
    let puts = 0, over = false;
    const half = Object.assign(Object.create(steps) as typeof steps, { put: (...given: Parameters<typeof steps.put>) => (++puts >= dies ? new Promise<never>(() => {}) : steps.put(...given)) });
    const first = copy("", new Reports(db, half)), envelope = new Envelope(60_000, () => {});
    void runReport(first.deps, envelope, mia, await first.deps.reports.open(id, mia, REQUEST)).then(() => { over = true; });
    for (let i = 0; i < 400 && puts < dies && !over; i++) await sleep(5);
    await sleep(30); // what else can be saved before the process dies
    envelope.end("dead");
    died = !over;
    if (died) {
      const second = new Envelope(2000, () => {});
      await runReport(copy().deps, second, mia, await row(id));
      second.end("test");
    }
    const { result } = await row(id);
    assert(result?.status === "done", `it died at save ${dies}: ${result?.status}`);
    assert.equal(result.text, "Many were late [D1].");
    assert(dies < 20);
    assert(died || dies > 5, "nothing was saved");
  }
});

test("a report that was saved before its first step begins at the beginning", async () => {
  const { deps, calls } = copy(), envelope = new Envelope(2000, () => {}), result = await runReport(deps, envelope, mia, await deps.reports.open("new", mia, REQUEST));
  envelope.end("test");
  assert.deepEqual([result.status, calls.length], ["done", 6]);
  assert.equal((await row("new")).starts, 1);
});

test("TODO 2: the next start continues what the last one has left behind", async () => {
  await copy("write").die("one");
  await copy("lamps").die("two");
  const next = copy();
  await next.goOn();
  assert.deepEqual(next.records.map(({ report, person, outcome }) => [report, person, outcome]), [["one", "mia", "continued: done"], ["two", "mia", "continued: done"]]);
  assert.notEqual(next.records[0]!.id, "one", "it is a new request, about an old report");
  assert.deepEqual([(await row("one")).starts, (await row("one")).result?.status], [2, "done"]);
  await copy().goOn();
  assert.equal((await row("one")).starts, 2, "a finished report isn't started again");
});

test("TODO 2: a report that kills the process every time is given up", async () => {
  await copy("write").die("bad");
  for (let start = 2; start <= MAX_STARTS; start++) await db.update(table).set({ starts: start });
  const next = copy();
  await next.goOn();
  assert.deepEqual([next.calls, next.records.map((one) => one.outcome), (await row("bad")).result], [[], ["given up"], { status: "failed" }]);
  assert.equal(await savedSteps("bad"), 0);
});

test("TODO 2: one report with a problem doesn't stop the others", async () => {
  const store = new Reports(db, steps), next = copy("", store), countStart = store.countStart.bind(store);
  store.countStart = (id, version) => (id === "first" ? Promise.reject(new Error("the database is busy")) : countStart(id, version));
  await store.open("first", mia, REQUEST);
  await db.insert(table).values({ id: "gone", person: "somebody who left", request: REQUEST, created: Date.now() + 1 });
  await db.insert(table).values({ id: "last", person: "mia", request: REQUEST, created: Date.now() + 2 });
  await next.goOn();
  assert.deepEqual(next.records.map((one) => one.report), ["first", "gone", "last"]);
  assert.match(next.records[0]!.outcome, /^error/);
  assert.equal((await row("first")).result, null, "it stays open for the next start");
  assert.equal((await row("gone")).result?.status, "failed", "nobody may read it any more");
  assert.equal((await row("last")).result?.status, "done");
});

test("TODO 1: every step is saved before the next one begins", async () => {
  let saving = 0;
  const slow = Object.assign(Object.create(steps) as typeof steps, { put: async (...given: Parameters<typeof steps.put>) => { saving++; await sleep(40); return steps.put(...given).finally(() => saving--); } });
  const { deps } = copy("", new Reports(db, slow)), envelope = new Envelope(2000, () => {}), open: number[] = [];
  const { write, criticize } = deps;
  deps.write = () => { open.push(saving); return write(); };
  deps.criticize = () => { open.push(saving); return criticize(); };
  await createReport(deps, envelope, mia, REQUEST);
  envelope.end("test");
  assert.deepEqual(open, [0, 0], "steps that were still being saved when the writer and the critic began");
});

test("a model can write characters that PostgreSQL refuses, and the report isn't lost", async () => {
  const { deps } = copy(), envelope = new Envelope(2000, () => {});
  deps.write = async () => "Many\0 were late \ud83d [D1].";
  await createReport(deps, envelope, mia, REQUEST);
  envelope.end("test");
  const { result } = await row(envelope.id);
  assert(result?.status === "done");
  assert.equal(result.text, "Many were late \ufffd [D1].");
});

test("a report that couldn't be saved at the beginning doesn't count", async () => {
  const store = new Reports(db, steps), { deps, calls } = copy("", store), envelope = new Envelope(2000, () => {});
  store.open = async () => { throw new Error("the database is busy"); };
  for (let i = 0; i < 4; i++) await assert.rejects(createReport(deps, envelope, mia, REQUEST), /busy/);
  envelope.end("test");
  assert.deepEqual(calls, []);
  assert.equal(deps.limit.reserve(mia, "2026-12-30"), true);
});

test("TODO 3: a finished report keeps its result, and none of its steps", async () => {
  const { deps } = copy(), envelope = new Envelope(2000, () => {}), { criticize } = deps;
  let before = 0;
  deps.criticize = async () => { before = await savedSteps(envelope.id); return criticize(); };
  const result = await createReport(deps, envelope, mia, REQUEST);
  envelope.end("test");
  assert(before > 0, "nothing was saved: do TODO 1 first");
  assert.deepEqual((await row(envelope.id)).result, result);
  assert.equal(await savedSteps(envelope.id), 0, "the steps hold the text of the documents");
});

test("TODO 3: when the steps can't be deleted, the person still gets the report", async () => {
  const stuck = Object.assign(Object.create(steps) as typeof steps, { deleteThread: async () => { throw new Error("the database is busy"); } });
  const { deps } = copy("", new Reports(db, stuck)), records: RequestRecord[] = [], envelope = new Envelope(2000, (record) => records.push(record));
  assert.equal((await createReport(deps, envelope, mia, REQUEST)).status, "done");
  envelope.end("done");
  assert.match(records[0]!.rounds.join(), /not deleted/);
});

test("TODO 1: when saving the result fails, no work is lost", async () => {
  const store = new Reports(db, steps), first = copy("", store), envelope = new Envelope(2000, () => {}), opened = await store.open("unlucky", mia, REQUEST);
  store.finish = async () => { throw new Error("the database is busy"); };
  await assert.rejects(runReport(first.deps, envelope, mia, opened), /busy/);
  envelope.end("test");
  const next = copy(), second = new Envelope(2000, () => {});
  await runReport(next.deps, second, mia, await row("unlucky"));
  second.end("test");
  assert.deepEqual([next.calls, (await row("unlucky")).result?.status], [[], "done"], "all steps were done, so no model is asked again");
});

test("steps that a crash has left behind are deleted at the next start, but only those of finished reports", async () => {
  const store = new Reports(db, steps);
  for (const id of ["over", "running"]) {
    await store.open(id, mia, REQUEST);
    await steps.put({ configurable: { thread_id: id, checkpoint_ns: "" } }, { v: 4, id: "1", ts: "", channel_values: {}, channel_versions: {}, versions_seen: {} }, { source: "loop", step: 0, parents: {} }, {});
  }
  await store.finish("over", { status: "failed" });
  await store.cleanUp();
  assert.deepEqual([await savedSteps("over"), await savedSteps("running")], [0, 1]);
});

test("TODO 3: a new version of the workflow begins again, and doesn't use old steps", async () => {
  await copy("write").die("old");
  assert(await savedSteps("old") > 0, "nothing was saved: do TODO 1 first");
  await db.update(table).set({ version: "another version" });
  const stuck = Object.assign(Object.create(steps) as typeof steps, { deleteThread: async () => { throw new Error("the database is busy"); } }), envelope = new Envelope(2000, () => {});
  await assert.rejects(runReport(copy("", new Reports(db, stuck)).deps, envelope, mia, await row("old")), /busy/);
  assert.equal((await row("old")).version, "another version", "as long as the old steps are there, the old version is too");
  const next = copy();
  await runReport(next.deps, envelope, mia, await row("old"));
  envelope.end("test");
  assert.equal(next.calls.length, 6);
  assert.equal((await row("old")).result?.status, "done");
  assert.notEqual((await row("old")).version, "another version");
});

test("everybody finds only their own reports, and the one with the fewest starts comes first", async () => {
  const store = new Reports(db, steps);
  await store.open("a", mia, REQUEST);
  await sleep(5);
  await store.open("b", omar, REQUEST);
  await store.countStart("a", "v");
  assert.equal(await store.find(omar, "a"), null);
  assert.equal((await store.find(mia, "a"))?.request, REQUEST);
  assert.deepEqual((await store.list(omar)).map((one) => one.id), ["b"]);
  assert.deepEqual((await store.unfinished()).map((one) => one.id), ["b", "a"]);
});

test("our stand-in for a pool: a transaction happens as a whole or not at all, and the others wait for it", async () => {
  const lite = await PGlite.create(), pool = poolFor(lite), seen = async () => (await pool.query("SELECT n FROM numbers ORDER BY n")).rows.map((one: { n: number }) => one.n);
  await pool.query("CREATE TABLE numbers (n int)");
  const client = await pool.connect();
  await client.query("BEGIN");
  await client.query("INSERT INTO numbers VALUES ($1)", [1]);
  let others = false;
  const waiting = seen().then((found) => { others = true; return found; });
  await sleep(30);
  assert.equal(others, false);
  await client.query("INSERT INTO numbers VALUES ($1)", [2]);
  await client.query("COMMIT");
  client.release();
  assert.deepEqual(await waiting, [1, 2]);
  const second = await pool.connect();
  await second.query("BEGIN ISOLATION LEVEL REPEATABLE READ");
  await second.query("INSERT INTO numbers VALUES (3)");
  await second.query("ROLLBACK");
  second.release();
  assert.deepEqual(await seen(), [1, 2]);
  await lite.close();
});

test("TODO 2: a real process is killed, and the next one finishes the report", { timeout: 60_000 }, async () => {
  const all = mkdtempSync(join(tmpdir(), "atlas-test-")), folder = join(all, "db"), script = fileURLToPath(new URL("../demo/one-report.ts", import.meta.url));
  try {
    const [, signal] = await once(spawn(process.execPath, [script, folder, "3"], { stdio: "ignore" }), "exit");
    assert.equal(signal, "SIGKILL");
    await once(spawn(process.execPath, [script, folder, "0"], { stdio: "ignore" }), "exit");
    const lines = readFileSync(`${folder}.log`, "utf8").trim().split("\n");
    assert.deepEqual(lines, ["call plan", "call research", "call research", "call research", "call research", "call write", "call criticize", "continued"], "only one part is looked up again");
  } finally {
    rmSync(all, { recursive: true, force: true });
  }
});
