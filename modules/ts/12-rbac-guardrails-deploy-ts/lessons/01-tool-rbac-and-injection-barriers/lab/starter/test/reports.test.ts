import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, beforeEach, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { eq, sql } from "drizzle-orm";
import { readCards } from "../src/cards.ts";
import { documents, people } from "../src/data.ts";
import { Drafts } from "../src/drafts.ts";
import { cardsFor } from "../src/inbox.ts";
import { openDatabase } from "../src/db/open.ts";
import { poolFor } from "../src/db/pool.ts";
import { reports as table } from "../src/db/schema.ts";
import { Envelope, type RequestRecord } from "../src/envelope.ts";
import { libraryOf } from "../src/library.ts";
import { MAX_STARTS, orderReport, runReport, type Report } from "../src/report.ts";
import type { Mail } from "../src/mail.ts";
import { Reports } from "../src/reports.ts";
import { threeADay } from "./three.ts";
import { KEY_MS } from "../src/tracker.ts";
import { work } from "../src/worker.ts";
import { PGlite } from "@electric-sql/pglite";

const { db, steps, close } = await openDatabase(), mia = people[0]!, omar = people[1]!, REQUEST = "Late parcels, lamps and wishes";
after(close);
beforeEach(() => db.delete(table));
const row = async (id: string) => (await db.select().from(table).where(eq(table.id, id)))[0]!;
const savedSteps = async (id: string) => (await db.execute<{ n: number }>(sql`SELECT (SELECT count(*) FROM steps.checkpoints WHERE thread_id = ${id})::int + (SELECT count(*) FROM steps.checkpoint_writes WHERE thread_id = ${id})::int + (SELECT count(*) FROM steps.checkpoint_blobs WHERE thread_id = ${id})::int AS n`)).rows[0]!.n;

/** The workers that died. They hang until the end of the tests. */
const dead: Envelope[] = [];
after(() => { for (const envelope of dead) { envelope.stop("cancelled"); envelope.end("dead"); } });

/** A copy of the app. `hangs` is the call at which it dies: nothing after it ever happens. All copies share one database. */
function copy(hangs = "", store = new Reports(db, steps)) {
  const calls: string[] = [], records: RequestRecord[] = [], mails: { mail: Mail; key: string }[] = [], library = libraryOf(documents.map((one) => ({ ...one })));
  const called = async <T>(name: string, value: T): Promise<T> => { calls.push(name); return name === hangs ? new Promise<never>(() => {}) : value; };
  const deps = {
    library, limit: threeADay(), window: 20_000, today: () => "2026-12-30", reports: store,
    plan: () => called("plan", ["parcels", "lamps", "wishes"]), askModel: (question: string) => called(question, { points: [{ claim: "Many were late", document: "D1", quote: "41 of 180 messages" }], missing: [] }),
    write: () => called("write", "Many were late [D1]."), criticize: () => called("criticize", []),
    sendMail: async (mail: Mail, key: string) => { mails.push({ mail, key }); await called("mail", null); },
  };
  /** One worker takes the next report, and works on it. */
  const once = async (deadlineMs = 2000) => {
    const row = await store.take(randomUUID());
    if (!row) return "nothing to do";
    const envelope = new Envelope(deadlineMs, (record) => records.push(record)), outcome = await runReport(deps, envelope, row).catch((error) => `error: ${error.message}`);
    envelope.end(outcome);
    return outcome;
  };
  /** The same, but the worker dies when the call hangs. Its lease runs out at once. */
  const die = async () => {
    const taken = (await store.take(randomUUID()))!, envelope = new Envelope(60_000, () => {});
    store.renew = async () => true; // a dead worker renews nothing
    void runReport(deps, envelope, taken).catch(() => {});
    for (let i = 0; i < 400 && !calls.includes(hangs); i++) await sleep(5);
    await sleep(50); // the steps before it are saved meanwhile
    dead.push(envelope);
    assert(calls.includes(hangs), `it never came to ${hangs}`);
    await leaseEnds();
  };
  return { deps, calls, records, mails, once, die };
}
const order = (id: string, recipient: typeof omar | null = null) => new Reports(db, steps).open(id, mia, REQUEST, "2026-12-30", recipient);
const leaseEnds = () => db.execute(sql`UPDATE reports SET lease_until = now() - interval '1 second' WHERE status = 'running'`);
const hoursPass = (hours: number) => db.execute(sql`UPDATE reports SET asked_at = asked_at - ${hours} * interval '1 hour', sending_since = sending_since - ${hours} * interval '1 hour'`);
/** Without `question`, it answers the question that is open now. */
const reply = async (person: typeof mia, id: string, answer: "send" | "refuse", question?: string) => new Reports(db, steps).answer(person, id, question ?? (await row(id)).asks?.id ?? "none", answer);
const mailOf = async (id: string) => { const { result } = await row(id); assert(result?.status === "done"); return result.mail; };

test("a report goes on with the step at which the worker died", async () => {
  for (const [hangs, again] of [["plan", ["plan", "parcels", "lamps", "wishes", "write", "criticize"]], ["lamps", ["lamps", "write", "criticize"]], ["write", ["write", "criticize"]], ["criticize", ["criticize"]]] as const) {
    await order(`report-${hangs}`);
    await copy(hangs).die();
    const next = copy();
    assert.equal(await next.once(), "done");
    assert.deepEqual(next.calls, again, `it died at ${hangs}`);
    const { result } = await row(`report-${hangs}`);
    assert(result?.status === "done");
    assert.deepEqual([result.text, result.parts.map((one) => one.status)], ["Many were late [D1].", ["found", "found", "found"]]);
    assert.equal(await savedSteps(`report-${hangs}`), 0, "the steps hold the text of the documents");
  }
});

test("two workers never take the same report", async () => {
  await order("a");
  await order("b");
  const taken = await Promise.all(["1", "2", "3"].map((lease) => new Reports(db, steps).take(lease)));
  assert.deepEqual(taken.map((one) => one?.id).sort(), ["a", "b", undefined]);
  assert.deepEqual([taken[0]!.status, taken[0]!.starts, taken[0]!.lease], ["running", 1, "1"]);
});

test("a report can be taken again when its lease has run out, and not before", async () => {
  await order("a");
  const store = new Reports(db, steps, 80);
  assert.equal((await store.take("first"))?.id, "a");
  assert.equal(await store.take("second"), null);
  await sleep(50);
  assert.equal(await store.renew("a", "first"), true);
  await sleep(50);
  assert.equal(await store.take("second"), null, "the first worker has renewed its lease");
  await sleep(50);
  assert.deepEqual([(await store.take("second"))?.id, (await row("a")).starts], ["a", 2]);
  assert.equal(await store.renew("a", "first"), false);
});

test("a report that has begun often comes after the others", async () => {
  await order("often");
  await sleep(5);
  await order("new");
  await db.update(table).set({ starts: 2 }).where(eq(table.id, "often"));
  const store = new Reports(db, steps);
  await db.insert(table).values({ id: "oldest", person: "mia", request: REQUEST, created: 1 });
  assert.deepEqual([(await store.take("1"))?.id, (await store.take("2"))?.id, (await store.take("3"))?.id], ["oldest", "new", "often"]);
});

test("a worker renews its lease while it works", async () => {
  const store = new Reports(db, steps, 90), one = copy("", store);
  one.deps.write = async () => { await sleep(300); return "Many were late [D1]."; };
  await order("slow");
  const working = one.once();
  await sleep(250);
  assert.equal(await store.take("other"), null);
  assert.equal(await working, "done");
});

test("a worker that has lost its report stops, and writes nothing", async () => {
  const store = new Reports(db, steps, 60), slow = copy("", store);
  let ended = false;
  slow.deps.write = () => new Promise<never>(() => {});
  await order("a");
  const started = performance.now(), working = slow.once().finally(() => { ended = true; });
  while ((await savedSteps("a")) === 0) await sleep(5);
  await db.update(table).set({ lease: "another worker", leaseUntil: sql`now() + interval '1 minute'` });
  assert.equal(await working, "lost");
  assert(ended && performance.now() - started < 1000, "it stops long before its deadline");
  assert.deepEqual([(await row("a")).lease, (await row("a")).result], ["another worker", null]);
  assert(await savedSteps("a") > 0, "the other worker needs the steps");
  const nothing: Report = { status: "failed" };
  assert.deepEqual([await store.finish("a", "old", nothing), await store.wait("a", "old", {} as never), await store.begin("a", "old", "v"), await store.sendingFor("a", "old")], [false, false, null, null]);
});

test("a report that kills the process every time is given up, and doesn't count", async () => {
  const next = copy();
  assert.equal(await next.deps.limit.reserve(mia, "2026-12-30", 1), true);
  await order("bad");
  for (let start = 1; start <= MAX_STARTS; start++) await copy("write").die();
  assert.equal(await next.once(), "given up: failed");
  assert.deepEqual([next.calls, (await row("bad")).result, await savedSteps("bad")], [[], { status: "failed" }, 0]);
  for (let i = 0; i < 3; i++) assert.equal(await next.deps.limit.reserve(mia, "2026-12-30", 1), true);
});

test("when another worker has the report, a failure doesn't give the limit back", async () => {
  const store = new Reports(db, steps), one = copy("", store);
  await one.deps.limit.reserve(mia, "2026-12-30", 1);
  one.deps.plan = async () => { await db.update(table).set({ lease: "another worker" }); return ["parcels"]; };
  one.deps.askModel = async () => { throw new Error("no model gave a usable answer"); };
  await order("a");
  assert.match(await one.once(), /lost|try again/);
  assert.equal((await row("a")).result, null);
  assert.deepEqual(await Promise.all([1, 2, 3].map(() => one.deps.limit.reserve(mia, "2026-12-30", 1))), [true, true, false]);
});

test("a report of somebody who left is given up", async () => {
  await db.insert(table).values({ id: "gone", person: "somebody who left", request: REQUEST, created: 1 });
  assert.equal(await copy().once(), "given up: failed");
});

test("a worker goes on after a problem, and takes one report after the other", async () => {
  const store = new Reports(db, steps), next = copy("", store), begin = store.begin.bind(store), stop = new AbortController(), records: RequestRecord[] = [];
  store.begin = (id, ...given) => (id === "first" ? Promise.reject(new Error("the database is busy")) : begin(id, ...given));
  await order("first");
  await sleep(5);
  await order("last");
  const working = work(next.deps, (record) => { records.push(record); if (records.length === 2) stop.abort(); }, stop.signal, { pollMs: 10 });
  await working;
  assert.match(records[0]!.outcome, /^error/);
  assert.deepEqual([records[1]!.outcome, (await row("first")).status], ["done", "running"], "when its lease has run out, the first one gets another try");
});

test("every step is saved before the next one begins", async () => {
  let saving = 0;
  const slow = Object.assign(Object.create(steps) as typeof steps, { put: async (...given: Parameters<typeof steps.put>) => { saving++; await sleep(40); return steps.put(...given).finally(() => saving--); } });
  const { deps, once } = copy("", new Reports(db, slow)), open: number[] = [], { write, criticize } = deps;
  deps.write = () => { open.push(saving); return write(); };
  deps.criticize = () => { open.push(saving); return criticize(); };
  await order("a");
  await once();
  assert.deepEqual(open, [0, 0], "steps that were still being saved when the writer and the critic began");
});

test("a model can write characters that PostgreSQL refuses, and the report isn't lost", async () => {
  const one = copy();
  one.deps.write = async () => "Many\0 were late \ud83d [D1].";
  await order("a");
  await order("b", omar);
  assert.deepEqual([await one.once(), await one.once()].sort(), ["done", "waiting"]);
  const { result } = await row("a"), { asks } = await row("b");
  assert(result?.status === "done");
  assert.deepEqual([result.text, asks?.report.text], ["Many were late \ufffd [D1].", "Many were late \ufffd [D1]."]);
});

test("a report that couldn't be saved at the beginning doesn't count", async () => {
  const store = new Reports(db, steps), { deps } = copy("", store);
  store.open = async () => { throw new Error("the database is busy"); };
  for (let i = 0; i < 4; i++) await assert.rejects(orderReport(deps, "a", mia, REQUEST, null), /busy/);
  assert.equal(await deps.limit.reserve(mia, "2026-12-30", 1), true);
});

test("when the steps can't be deleted, the report is still finished", async () => {
  const stuck = Object.assign(Object.create(steps) as typeof steps, { deleteThread: async () => { throw new Error("the database is busy"); } }), one = copy("", new Reports(db, stuck));
  await order("a");
  await db.update(table).set({ version: null });
  one.deps.reports.steps.deleteThread = async (id) => { if ((await row(id)).result) throw new Error("the database is busy"); };
  assert.equal(await one.once(), "done");
  assert.match(one.records[0]!.rounds.join(), /not deleted/);
});

test("when saving the result fails, no work is lost", async () => {
  const store = new Reports(db, steps), first = copy("", store), next = copy();
  store.finish = async () => { throw new Error("the database is busy"); };
  await order("unlucky");
  assert.match(await first.once(), /busy/);
  await leaseEnds();
  assert.deepEqual([await next.once(), next.calls], ["done", []], "all steps were done, so no model is asked again");
});

test("steps that a crash has left behind are deleted at the next start, but only those of finished reports", async () => {
  const store = new Reports(db, steps);
  for (const id of ["over", "running"]) {
    await order(id);
    await steps.put({ configurable: { thread_id: id, checkpoint_ns: "" } }, { v: 4, id: "1", ts: "", channel_values: {}, channel_versions: {}, versions_seen: {} }, { source: "loop", step: 0, parents: {} }, {});
  }
  await store.take("me");
  await store.finish("over", "me", { status: "failed" });
  await store.cleanUp();
  assert.deepEqual([await savedSteps("over"), await savedSteps("running")], [0, 1]);
});

test("a new version of the workflow begins again, and doesn't use old steps", async () => {
  await order("old");
  await copy("write").die();
  await db.update(table).set({ version: "another version" });
  const stuck = Object.assign(Object.create(steps) as typeof steps, { deleteThread: async () => { throw new Error("the database is busy"); } });
  assert.match(await copy("", new Reports(db, stuck)).once(), /busy/);
  assert.equal((await row("old")).version, "another version", "as long as the old steps are there, the old version is too");
  await leaseEnds();
  const next = copy();
  assert.deepEqual([await next.once(), next.calls.length], ["done", 6]);
  assert.notEqual((await row("old")).version, "another version");
});

test("everybody finds only their own reports", async () => {
  const store = new Reports(db, steps);
  await store.open("a", mia, REQUEST, "2026-12-30");
  await store.open("b", omar, REQUEST, "2026-12-30");
  assert.equal(await store.find(omar, "a"), null);
  assert.equal((await store.find(mia, "a"))?.request, REQUEST);
  assert.deepEqual((await store.list(omar)).map((one) => one.id), ["b"]);
});

test("a report for somebody else stops with a question, and no worker has it any more", async () => {
  const one = copy();
  await order("a", omar);
  assert.equal(await one.once(), "waiting");
  const { status, lease, starts, asks, result } = await row("a");
  assert.deepEqual([status, lease, starts, result, asks?.to, asks?.report.text], ["waiting", null, 0, null, "omar", "Many were late [D1]."]);
  assert(await savedSteps("a") > 0, "the steps wait too");
  assert.deepEqual([await one.once(), one.mails], ["nothing to do", []]);
});

test("when the worker dies before it can save the question, the next one asks", async () => {
  const store = new Reports(db, steps), next = copy();
  store.wait = async () => { throw new Error("dead"); };
  await order("a", omar);
  await copy("", store).once();
  await leaseEnds();
  assert.deepEqual([await next.once(), next.calls, (await row("a")).asks?.to], ["waiting", [], "omar"]);
});

test("after the answer, no model is asked again", async () => {
  const first = copy(), next = copy();
  await order("no", omar);
  await first.once();
  assert.equal(await reply(mia, "no", "refuse"), true);
  assert.deepEqual([await next.once(), next.calls, await mailOf("no")], ["done", [], { to: "omar", status: "refused" }]);
  assert.equal(await savedSteps("no"), 0);
});

test("only the person who asked for the report can answer, and only the first answer counts", async () => {
  const store = new Reports(db, steps);
  await order("a", omar);
  assert.equal(await reply(mia, "a", "send"), false, "there is no question yet");
  await copy().once();
  assert.equal(await reply(omar, "a", "send"), false);
  assert.deepEqual(await Promise.all([reply(mia, "a", "refuse"), reply(mia, "a", "send")]), [true, false]);
  await copy().once();
  assert.equal((await mailOf("a"))?.status, "refused");
  assert.equal(await reply(mia, "a", "send"), false);
});

test("after 48 hours, a yes comes too late", async () => {
  const store = new Reports(db, steps), one = copy();
  await order("a", omar);
  await one.once();
  await hoursPass(47);
  await store.expire();
  assert.equal((await row("a")).status, "waiting");
  await hoursPass(1);
  assert.equal(await reply(mia, "a", "send"), false);
  await store.expire();
  await one.once();
  assert.deepEqual([await mailOf("a"), one.mails], [{ to: "omar", status: "expired" }, []]);
  await store.expire();
  assert.equal((await row("a")).status, "finished", "it doesn't go back into the queue");
});

test("a mail that went out before the crash doesn't go out twice", async () => {
  const first = copy("mail"), next = copy();
  await order("a", omar);
  await next.once();
  await reply(mia, "a", "send");
  await first.die();
  assert.equal(await next.once(), "done");
  assert.deepEqual(next.mails, first.mails, "the same mail with the same key, so the mail service knows it again");
  assert.match(next.mails[0]!.key, /a/);
  assert.equal((await mailOf("a"))?.status, "sent");
});

test("TODO 1: who has lost the right in the meantime can't send, also after a yes", async () => {
  const one = copy(), role = mia.role;
  await order("a", omar);
  await one.once();
  await reply(mia, "a", "send");
  try {
    mia.role = "trainee";
    await one.once();
    assert.deepEqual([(await mailOf("a"))?.status, one.mails], ["not allowed", []]);
  } finally { mia.role = role; }
});

test("TODO 1: if the mail may already be out, Atlas says that it doesn't know", async () => {
  const first = copy("mail"), next = copy(), role = mia.role;
  await order("a", omar);
  await next.once();
  await reply(mia, "a", "send");
  await first.die();
  try {
    mia.role = "trainee";
    await next.once();
    assert.deepEqual([(await mailOf("a"))?.status, next.mails], ["unknown", []]);
  } finally { mia.role = role; }
});

test("when a document has changed since the question, nothing is sent", async () => {
  const one = copy();
  await order("a", omar);
  await one.once();
  const find = one.deps.library.find;
  one.deps.library.find = async (person, id) => { const found = await find(person, id); return found && { ...found, text: `${found.text} Correction: 45.` }; };
  await reply(mia, "a", "send");
  await one.once();
  assert.deepEqual([(await mailOf("a"))?.status, one.mails], ["outdated", []]);
});

test("after a day, the key no longer protects us, so we don't try again", async () => {
  const first = copy("mail"), next = copy();
  await order("a", omar);
  await next.once();
  await reply(mia, "a", "send");
  await first.die();
  await hoursPass(KEY_MS / 3_600_000 + 1);
  await next.once();
  assert.deepEqual([(await mailOf("a"))?.status, next.mails], ["unknown", []]);
});

test("when the mail service never answers, the report is still there, and says that we don't know", async () => {
  const one = copy();
  one.deps.sendMail = async () => { throw new Error("no answer"); };
  await order("a", omar);
  await one.once();
  await reply(mia, "a", "send");
  for (let i = 1; i < MAX_STARTS; i++) {
    assert.equal(await one.once(), "try again");
    assert.equal(await one.once(), "nothing to do", "not at once, but when the lease has run out");
    await leaseEnds();
  }
  assert.equal(await one.once(), "done");
  assert.equal((await mailOf("a"))?.status, "unknown");
});

test("an answer to the text of an old version doesn't count for the new text", async () => {
  const one = copy();
  await order("a", omar);
  await one.once();
  await db.update(table).set({ version: "another version" });
  assert.equal(await reply(mia, "a", "send"), true);
  one.deps.write = async () => "Another text [D1].";
  assert.equal(await one.once(), "waiting");
  assert.deepEqual([one.mails, (await row("a")).answer, (await row("a")).asks?.report.text], [[], null, "Another text [D1]."]);
});

test("an old answer doesn't count either when the worker dies before it can ask again", async () => {
  const store = new Reports(db, steps), next = copy();
  await order("a", omar);
  await next.once();
  await db.update(table).set({ version: "another version" });
  await reply(mia, "a", "send");
  store.wait = async () => { throw new Error("dead"); };
  await copy("", store).once();
  await leaseEnds();
  assert.deepEqual([await next.once(), next.mails], ["waiting", []]);
});

test("a yes to an old question isn't a yes to the new one", async () => {
  const one = copy();
  await order("a", omar);
  await one.once();
  const old = (await row("a")).asks!.id;
  await db.update(table).set({ version: "another version" });
  await reply(mia, "a", "send");
  await one.once();
  assert.equal(await reply(mia, "a", "send", old), false, "an old page still shows the old text");
  assert.equal(await reply(mia, "a", "send"), true);
});

test("the workers look for questions that nobody has answered", async () => {
  const one = copy(), stop = new AbortController();
  await order("a", omar);
  await one.once();
  await hoursPass(48);
  await work(one.deps, () => stop.abort(), AbortSignal.any([stop.signal, AbortSignal.timeout(2_000)]), { pollMs: 10 });
  assert.equal((await mailOf("a"))?.status, "expired");
});

test("when the report breaks off, nobody is asked, and nothing is sent", async () => {
  const one = copy();
  one.deps.write = async () => { throw new Error("no model gave a usable answer"); };
  await order("a", omar);
  for (let i = 1; i < MAX_STARTS; i++) {
    assert.equal(await one.once(), "try again");
    await leaseEnds();
  }
  assert.equal(await one.once(), "done");
  assert.deepEqual([await mailOf("a"), one.mails, one.calls], [{ to: "omar", status: "not sent" }, [], ["plan", "parcels", "lamps", "wishes"]]);
});

/** Works on a report for Omar until it is finished, and says yes when it is asked. In the first run after `from`, the save number `at` goes wrong. */
async function withBadSave(id: string, from: "queued" | "answered", at: number, bad: () => Promise<never>) {
  let puts = 0, armed = from === "queued";
  const wrap = (name: "put" | "putWrites") => (...given: unknown[]) => (armed && ++puts === at ? bad() : (steps[name] as (...given: unknown[]) => Promise<unknown>).apply(steps, given));
  const first = copy("", new Reports(db, Object.assign(Object.create(steps) as typeof steps, { put: wrap("put"), putWrites: wrap("putWrites") }))), next = copy();
  await order(id, omar);
  if (from === "answered") { await next.once(); await reply(mia, id, "send"); armed = true; }
  const envelope = new Envelope(60_000, () => {});
  let over = false;
  dead.push(envelope);
  void runReport(first.deps, envelope, (await first.deps.reports.take(randomUUID()))!).then(() => { over = true; }, () => { over = true; });
  for (let i = 0; i < 400 && puts < at && !over; i++) await sleep(5);
  await sleep(30);
  armed = false;
  for (let i = 0; i < 5 && (await row(id)).status !== "finished"; i++) {
    await leaseEnds();
    if ((await row(id)).status === "waiting") await reply(mia, id, "send");
    await next.once();
  }
  const { asks, result } = await row(id), mails = [...first.mails, ...next.mails];
  return { reached: puts >= at, asks, result, mails };
}
for (const [what, bad] of [["the worker dies", () => new Promise<never>(() => {})], ["the database is busy", () => Promise.reject(new Error("the database is busy"))]] as const) {
  test(`when ${what} while any step is being saved, Omar still gets the mail, once`, async () => {
    for (const from of ["queued", "answered"] as const) for (let at = 1, reached = true; reached; at++) {
      const id = `${from}-${at}`, end = await withBadSave(id, from, at, bad);
      ({ reached } = end);
      assert(end.result?.status === "done", `${id}: ${end.result?.status}`);
      assert.deepEqual([end.result.text, end.result.mail?.status, new Set(end.mails.map((one) => JSON.stringify(one))).size], ["Many were late [D1].", "sent", 1], id);
      if (!reached) assert(at > 3, `only ${at - 1} saves in ${from}`);
      await db.delete(table);
    }
  });
}

test("when the mail may be out, a new version or a changed document can't take it back", async () => {
  for (const what of ["version", "document"]) {
    const first = copy("mail"), next = copy();
    await order(what, omar);
    await next.once();
    await reply(mia, what, "send");
    await first.die();
    if (what === "version") await db.update(table).set({ version: "another version" });
    else next.deps.library.find = async () => null;
    next.calls.length = 0;
    assert.equal(await next.once(), "done");
    assert.deepEqual([await mailOf(what), next.calls, next.mails], [{ to: "omar", status: "unknown" }, [], []], what);
  }
});

test("a save that never ends can't hold a worker or a report for ever", async () => {
  const stuck = copy("", new Reports(db, Object.assign(Object.create(steps) as typeof steps, { put: () => new Promise<never>(() => {}) }), 60));
  await order("a");
  assert.equal(await stuck.once(200), "stopped");
});

test("Mia reads if we have tried to send the mail, also when the last try goes wrong", async () => {
  for (const [id, status] of [["tried", "unknown"], ["never tried", "not sent"]] as const) {
    const one = copy();
    await order(id, omar);
    await one.once();
    await reply(mia, id, "send");
    if (status === "unknown") one.deps.sendMail = async () => { throw new Error("no answer"); };
    else one.deps.library.find = async () => { throw new Error("the database is busy"); };
    await db.update(table).set({ starts: MAX_STARTS - 1 });
    assert.equal(await one.once(), "done");
    assert.equal((await mailOf(id))?.status, status);
  }
});

test("when a new version breaks off, the old answer doesn't count for what it has found", async () => {
  const one = copy();
  await order("a", omar);
  await one.once();
  await reply(mia, "a", "send");
  await db.update(table).set({ version: "another version", starts: MAX_STARTS - 1 });
  one.deps.write = async () => { throw new Error("no model gave a usable answer"); };
  assert.equal(await one.once(), "done");
  assert.deepEqual([await mailOf("a"), one.mails], [{ to: "omar", status: "not sent" }, []]);
});

test("a no stays a no, and the report stays", async () => {
  const one = copy(), store = new Reports(db, steps), broken = copy("", store);
  await order("a", omar);
  await one.once();
  await reply(mia, "a", "refuse");
  await db.update(table).set({ version: "another version" });
  one.calls.length = 0;
  assert.deepEqual([await one.once(), (await mailOf("a"))?.status, one.calls], ["done", "refused", []], "a new version doesn't ask again");
  await order("b", omar);
  await one.once();
  await reply(mia, "b", "refuse");
  store.finish = async () => { throw new Error("the database is busy"); };
  for (let i = 0; i < MAX_STARTS; i++) { await broken.once(); await leaseEnds(); }
  assert.deepEqual([await one.once(), (await mailOf("b"))?.status], ["given up: done", "refused"]);
});

test("a worker that wakes up late changes nothing, and Mia keeps the text that Omar has", async () => {
  const store = new Reports(db, steps), late = copy("", store), next = copy();
  let wake = (_text: string) => {};
  store.renew = async () => true; // it hangs so badly that it doesn't even look at its lease
  late.deps.write = () => { late.calls.push("write"); return new Promise((done) => { wake = done; }); };
  await order("a", omar);
  const working = late.once(20_000);
  while (!late.calls.includes("write")) await sleep(5);
  await leaseEnds();
  assert.equal(await next.once(), "waiting");
  const before = await savedSteps("a");
  store.renew = Reports.prototype.renew;
  wake("Another text [D1].");
  await working;
  assert.equal(await savedSteps("a"), before);
  await reply(mia, "a", "send");
  await next.once();
  const { result } = await row("a");
  assert(result?.status === "done");
  assert.deepEqual([result.text, next.mails[0]!.mail.text], ["Many were late [D1].", "Many were late [D1]."]);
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

test("a real process is killed, and the next one finishes the report", { timeout: 60_000 }, async () => {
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

const change = (id: string, question: string, text: string, person = mia) => new Reports(db, steps).change(person, id, question, text);
test("TODO 3: a changed text is a new question, and Omar gets exactly this text", async () => {
  await order("a", omar);
  await copy().once();
  const old = (await row("a")).asks!;
  assert.equal(await change("a", old.id, "41 were late [D1]."), true);
  const { asks, status } = await row("a");
  assert.notEqual(asks!.id, old.id);
  assert.deepEqual([status, asks!.to, asks!.report.text, asks!.was], ["waiting", "omar", "41 were late [D1].", "Many were late [D1]."]);
  assert.equal(await reply(mia, "a", "send", old.id), false, "a yes to the old text");
  assert.equal(await reply(mia, "a", "send", asks!.id), true);
  const next = copy();
  assert.equal(await next.once(), "done");
  assert.deepEqual(next.mails.map((one) => one.mail.text), ["41 were late [D1]."]);
  const { result } = await row("a");
  assert(result?.status === "done");
  assert.equal(result.text, "41 were late [D1].");
});
test("TODO 3: after two changes, we still know what Atlas wrote", async () => {
  await order("a", omar);
  await copy().once();
  await change("a", (await row("a")).asks!.id, "One");
  await change("a", (await row("a")).asks!.id, "Two \0");
  const { asks } = await row("a");
  assert.deepEqual([asks!.report.text, asks!.was, asks!.report.sources], ["Two ", "Many were late [D1].", []], "D1 isn't in the text any more");
});
test("TODO 3: a change to an old question changes nothing", async () => {
  await order("a", omar);
  await copy().once();
  const { id } = (await row("a")).asks!;
  assert.equal(await change("a", id, "Mine", omar), false, "another person");
  assert.equal(await change("b", id, "Mine"), false);
  await change("a", id, "First window");
  assert.equal(await change("a", id, "Second window"), false);
  assert.equal((await row("a")).asks!.report.text, "First window");
  await reply(mia, "a", "send");
  assert.equal(await change("a", (await row("a")).asks!.id, "Too late"), false, "Mia has said yes already");
  assert.equal((await row("a")).asks!.report.text, "First window");
});
test("TODO 3: two changes, or a change and a yes, at the same moment: only one of them counts", async () => {
  for (const other of [(id: string) => change("a", id, "B"), (id: string) => reply(mia, "a", "send", id)]) {
    await db.delete(table);
    await steps.deleteThread("a");
    await order("a", omar);
    await copy().once();
    const { id } = (await row("a")).asks!, won = await Promise.all([change("a", id, "A"), other(id)]);
    assert.equal(won.filter(Boolean).length, 1);
  }
});
test("TODO 3: a changed text has two days of its own", async () => {
  await order("a", omar);
  await copy().once();
  await hoursPass(47);
  await change("a", (await row("a")).asks!.id, "New");
  await hoursPass(2);
  await new Reports(db, steps).expire();
  assert.equal((await row("a")).status, "waiting");
  assert.equal(await reply(mia, "a", "send"), true);
});
test("TODO 3: an objection goes away together with its statement", async () => {
  await order("a", omar);
  const one = copy();
  one.deps.criticize = async () => [{ statement: "Many were late", why: "D1 has a number" }] as never;
  for (let i = 0; i < 3 && (await row("a")).status !== "waiting"; i++) await one.once();
  assert.equal((await row("a")).asks!.report.objections.length, 1);
  await change("a", (await row("a")).asks!.id, "In short: many were LATE [D1].");
  assert.equal((await row("a")).asks!.report.objections.length, 1);
  await change("a", (await row("a")).asks!.id, "41 were late");
  assert.equal((await row("a")).asks!.report.objections.length, 0);
});

test("the card shows each step of a mail", async () => {
  const store = new Reports(db, steps), cards = async () => (await cardsFor({ reports: store, drafts: new Drafts(db) }, mia)).filter((one) => one.kind === "mail"), card = async () => (await cards())[0]!;
  await order("alone");
  assert.deepEqual(await cards(), [], "a report only for Mia is no mail");
  await db.delete(table);
  await order("a", omar);
  assert.deepEqual(await card(), { kind: "mail", id: "a", to: "Omar", subject: REQUEST, state: "writing", question: null, text: null, was: null, doubts: [] });
  await copy().once();
  const { asks } = await row("a");
  assert.deepEqual(await card(), { kind: "mail", id: "a", to: "Omar", subject: REQUEST, state: "open", question: asks!.id, text: "Many were late [D1].", was: null, doubts: [] });
  assert.deepEqual(readCards(await cards()), await cards(), "the page knows all of this");
  await reply(mia, "a", "send");
  assert.deepEqual([(await card()).state, (await card()).question], ["sending", null], "there is nothing left to answer");
  await copy().once();
  assert.deepEqual([(await card()).state, (await card()).text], ["sent", "Many were late [D1]."]);
  assert.deepEqual(await cardsFor({ reports: store, drafts: new Drafts(db) }, omar), []);
});
test("a no, no answer, and a report that failed have cards of their own", async () => {
  const store = new Reports(db, steps), state = async () => (await cardsFor({ reports: store, drafts: new Drafts(db) }, mia)).map((one) => one.state);
  await order("a", omar);
  await copy().once();
  await reply(mia, "a", "refuse");
  assert.deepEqual(await state(), ["refused"]);
  await copy().once();
  assert.deepEqual(await state(), ["refused"]);
  await db.delete(table);
  await order("b", omar);
  await copy().once();
  await hoursPass(49);
  await store.expire();
  assert.deepEqual(await state(), ["expired"]);
  await db.delete(table);
  await order("c", omar);
  const broken = copy();
  broken.deps.askModel = async () => { throw new Error("no provider"); };
  await broken.once();
  assert.deepEqual(await state(), ["failed"]);
});
test("old cards disappear, but only if they are finished", async () => {
  const store = new Reports(db, steps), drafts = new Drafts(db);
  await order("old", omar);
  await copy().once();
  await sleep(2);
  for (let i = 0; i < 12; i++) await order(`new-${i}`, omar);
  await drafts.save(mia, [{ id: "t1", title: "A", document: "D1", quote: "41" }, { id: "t2", title: "B", document: "D1", quote: "41" }]);
  await drafts.markAsked("t2", 1);
  const done = Array.from({ length: 12 }, (_, i) => `done-${i}`);
  await drafts.save(mia, done.map((id) => ({ id, title: id, document: "D1", quote: "41" })));
  for (const id of done) await drafts.markCreated(id, "AT-1");
  const cards = await cardsFor({ reports: store, drafts }, mia);
  assert.equal(cards.filter((one) => one.state === "writing").length, 12, "these still go on");
  assert(cards.some((one) => one.id === "old"));
  assert.deepEqual(cards.filter((one) => one.kind === "task").map((one) => one.id), [...done.slice(2).reverse(), "t2", "t1"]);
  assert.deepEqual(cards.slice(-2).map((one) => one.state), ["unknown", "open"]);
});
