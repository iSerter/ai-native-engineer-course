import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { sql } from "drizzle-orm";
import { createBrief } from "../src/brief.ts";
import { cacheIn, keyOf } from "../src/cache.ts";
import { documents, people, type Document } from "../src/data.ts";
import { openDatabase } from "../src/db/open.ts";
import { readings, reports as reportsTable, usage } from "../src/db/schema.ts";
import { Envelope } from "../src/envelope.ts";
import { libraryIn, libraryOf } from "../src/library.ts";
import { savedModel } from "../src/models.ts";
import { savedReporters } from "../src/report-models.ts";
import { savedScore } from "../src/rerank.ts";
import { fillLibrary } from "../src/seed.ts";
import { savedEmbed } from "../src/embed.ts";
import { draftTasks } from "../src/assistant.ts";
import { Drafts } from "../src/drafts.ts";
import { FOR_A_REPORT, limitIn, noLimit, usedIn } from "../src/limit.ts";
import { NoUsableReply } from "../src/llm/call.ts";
import type { Attempt } from "../src/llm/types.ts";
import type { AskModel } from "../src/model.ts";
import { orderReport, runReport } from "../src/report.ts";
import { Reports } from "../src/reports.ts";

const { db, steps, close } = await openDatabase(), mia = people[0]!, omar = people[1]!, DAY = "2026-12-30", QUESTION = "Which parcels were late?";
after(close);
beforeEach(async () => { await db.delete(usage); await db.delete(readings); });
const used = async () => (await db.select().from(usage)).map((one) => [one.person, one.day, one.tokens]);
const attempt = (tokensIn: number, tokensOut: number, result = "ok"): Attempt => ({ route: "a/b", result, problems: [], alert: false, ms: 1, tokensIn, tokensOut });
const GOOD = { points: [{ claim: "Many were late", document: "D1", quote: "41 of 180 messages" }], missing: [] };

test("TODO 2: reserving counts at once, for each person and each day", async () => {
  const limit = limitIn(db, { free: 100, pro: 1000 });
  assert.deepEqual([await limit.reserve(mia, DAY, 60), await limit.reserve(mia, DAY, 50), await limit.reserve(mia, DAY, 40), await limit.reserve(mia, DAY, 1)], [true, false, true, false]);
  assert.deepEqual([await limit.reserve(mia, "2026-12-31", 60), await limit.reserve(omar, DAY, 900)], [true, true]);
  assert.equal(await limit.reserve({ ...mia, id: "ben" }, DAY, 101), false, "the first one of a day can be too much as well");
  assert.deepEqual((await used()).sort(), [["mia", DAY, 100], ["mia", "2026-12-31", 60], ["omar", DAY, 900]]);
});

test("TODO 2: twenty requests at the same moment don't get more than there is", async () => {
  const limit = limitIn(db, { free: 100, pro: 100 }), taken = await Promise.all(Array.from({ length: 20 }, () => limit.reserve(mia, DAY, 30)));
  assert.equal(taken.filter(Boolean).length, 3);
  assert.deepEqual(await used(), [["mia", DAY, 90]]);
});

test("TODO 2: afterwards the real number counts, and 0 gives everything back", async () => {
  const limit = limitIn(db, { free: 100, pro: 100 });
  for (const [person, day] of [[mia, "2026-12-29"], [omar, DAY], [mia, DAY]] as const) await limit.reserve(person, day, 80);
  await limit.settle(mia, DAY, 80, 25);
  assert.deepEqual((await used()).sort(), [["mia", "2026-12-29", 80], ["mia", DAY, 25], ["omar", DAY, 80]]);
  await db.delete(usage).where(sql`tokens = 80`);
  await limit.reserve(mia, DAY, 70);
  await limit.settle(mia, DAY, 70, 0);
  assert.deepEqual(await used(), [["mia", DAY, 25]]);
  await limit.reserve(mia, DAY, 70);
  await limit.settle(mia, DAY, 70, 90); // it was more than we thought, and that counts too
  assert.deepEqual([await used(), await limit.reserve(mia, DAY, 1)], [[["mia", DAY, 115]], false]);
});

async function brief(askModel: AskModel, { limit = limitIn(db), cache = undefined as ReturnType<typeof cacheIn> | undefined, person = mia, question = QUESTION, texts = documents as Document[], day = DAY, deadline = 1000 } = {}) {
  const envelope = new Envelope(deadline, () => {});
  try { return await createBrief({ library: libraryOf(texts), limit, cache, askModel, window: 20_000, today: () => day }, envelope, person, question); } finally { envelope.end("test"); }
}
const answers = (value: unknown = GOOD, ...attempts: Attempt[]) => {
  const model = Object.assign((async (_q, _d, _s, report) => { model.calls++; attempts.forEach(report); return value; }) as AskModel, { calls: 0 });
  return model;
};

test("TODO 2: a brief counts with what its calls have used, also the rejected one", async () => {
  assert.equal((await brief(answers(GOOD, attempt(900, 200, "rejected"), attempt(1000, 100)))).status, "done");
  assert.deepEqual(await used(), [["mia", DAY, 2200]]);
  assert.equal((await brief(async (_q, _d, _s, report) => { report(attempt(900, 200, "rejected")); throw new Error("no model"); })).status, "failed");
  assert.deepEqual(await used(), [["mia", DAY, 2200]], "a brief that failed doesn't count");
});

test("TODO 2: a report counts with its real tokens, over all its runs", async () => {
  await db.delete(reportsTable);
  const reports = new Reports(db, steps), limit = limitIn(db), spends = (value: unknown, tokens: number) => async (...given: unknown[]) => { (given.find((one) => typeof one === "function") as (one: Attempt) => void)(attempt(tokens, 0)); return value; };
  let broken = true;
  const deps = {
    library: libraryOf(documents), limit, window: 20_000, today: () => DAY, reports, sendMail: async () => {}, plan: spends(["parcels", "lamps"], 100), askModel: spends(GOOD, 1000) as unknown as AskModel,
    write: async (...given: unknown[]) => { if (broken) throw new Error("the process has a problem"); return spends("Many were late [D1].", 10_000)(...given); }, criticize: spends([], 500),
  };
  assert.equal((await orderReport(deps as never, "r1", mia, "Late parcels and lamps", null)).status, "queued");
  assert.deepEqual(await used(), [["mia", DAY, FOR_A_REPORT]]);
  const run = async () => { const envelope = new Envelope(5000, () => {}), end = await runReport(deps as never, envelope, (await reports.take("worker"))!); envelope.end(end); return end; };
  const first = await run();
  broken = false;
  assert.equal(first, "try again");
  await db.execute("UPDATE reports SET lease_until = now() - interval '1 second'"); 
  assert.equal(await run(), "done");
  assert.deepEqual(await used(), [["mia", DAY, 100 + 2000 + 10_500]]);
  // And one that waits for an answer in the middle
  await db.delete(usage);
  await orderReport(deps as never, "r2", mia, "Late parcels and lamps", omar);
  assert.equal(await run(), "waiting");
  assert.deepEqual(await used(), [["mia", DAY, FOR_A_REPORT]]);
  const [{ id }] = (await db.execute<{ id: string }>("SELECT asks ->> 'id' AS id FROM reports WHERE id = 'r2'")).rows as [{ id: string }];
  assert.equal(await reports.answer(mia, "r2", id, "refuse"), true);
  assert.equal(await run(), "done");
  assert.deepEqual(await used(), [["mia", DAY, 100 + 2000 + 10_500]]);
});

test("TODO 2: a free day has room for two reports at the same moment, or three one after the other", async () => {
  const limit = limitIn(db);
  assert.deepEqual([await limit.reserve(mia, DAY, FOR_A_REPORT), await limit.reserve(mia, DAY, FOR_A_REPORT), await limit.reserve(mia, DAY, FOR_A_REPORT)], [true, true, false]);
  await db.delete(usage);
  const oneAfterTheOther = [];
  for (let n = 0; n < 4; n++) {
    oneAfterTheOther.push(await limit.reserve(mia, DAY, FOR_A_REPORT));
    if (oneAfterTheOther.at(-1)) await limit.settle(mia, DAY, FOR_A_REPORT, 12_683); // the report that we recorded
  }
  assert.deepEqual(oneAfterTheOther, [true, true, true, false]);
});

test("TODO 3: the same question about the same documents is answered once, and costs once", async () => {
  const cache = cacheIn(db), model = answers(GOOD, attempt(1000, 100)), first = await brief(model, { cache }), second = await brief(model, { cache, question: "  which PARCELS were  late? " });
  assert.deepEqual(second, first);
  assert.equal(model.calls, 1);
  assert.deepEqual(await used(), [["mia", DAY, 1100]]);
  assert.equal((await brief(model, { cache, person: { ...mia, id: "ben" } })).status, "done"); // the same team
  assert.equal(model.calls, 1);
  assert.equal((await brief(model, { cache, limit: { ...noLimit, reserve: async () => false } })).status, "done", "it costs nothing, so it goes on when the day is used up");
});

test("TODO 3: if anything is different, the model is asked", async () => {
  const cache = cacheIn(db), model = answers(), changed = documents.map((one) => (one.id === "D2" ? { ...one, text: `${one.text} And one more.` } : one));
  await brief(model, { cache });
  await brief(model, { cache, question: "Which parcels were not late?" });
  await brief(model, { cache, texts: changed });
  await brief(model, { cache, day: "2026-12-31" });
  assert.equal(model.calls, 4);
  const read = documents.slice(0, 2), key = keyOf(DAY, mia, QUESTION, read, "small");
  assert.notEqual(keyOf(DAY, { ...mia, team: "management" }, QUESTION, read, "small"), key, "another team");
  assert.notEqual(keyOf(DAY, mia, QUESTION, read.map((one) => ({ ...one, title: `${one.title}!` })), "small"), key);
  assert.notEqual(keyOf(DAY, mia, QUESTION, read, "small", "other instructions"), key);
  assert.notEqual(keyOf(DAY, mia, QUESTION, read, "large"), key, "another model");
  assert.equal(keyOf(DAY, { ...mia, id: "ben" }, QUESTION, read, "small"), key);
});

test("TODO 3: only a good answer is kept, and only for a day", async () => {
  const cache = cacheIn(db), count = async () => (await db.select().from(readings)).length;
  await brief(answers({ points: [...GOOD.points, { claim: "Invented", document: "D1", quote: "not in the text" }], missing: [] }), { cache });
  await brief(async () => { throw new Error("no model"); }, { cache });
  const cutOff = await brief(async () => { throw new NoUsableReply([JSON.stringify(GOOD)]); }, { cache });
  assert(cutOff.status === "done" && cutOff.partial);
  assert.equal(await count(), 0);
  await brief(answers(), { cache });
  await brief(answers(), { cache, day: "2026-12-31" });
  assert.deepEqual((await db.select().from(readings)).map((one) => one.day), ["2026-12-31"]);
});

test("without its cache, Atlas still works", async () => {
  const cache = { models: "small", find: async () => { throw new Error("no connection"); }, save: async () => { throw new Error("no connection"); } };
  assert.equal((await brief(answers(), { cache })).status, "done");
});

test("the calls of a request are added up", () => {
  assert.deepEqual([usedIn([attempt(1, 2), attempt(3, 4)], 7), usedIn([]), usedIn([], 7), usedIn([attempt(0, 0, "timeout")], 7)], [10, 0, 7, 7]);
  const refused = ["http 429", "http 529", "no credit", "no connection"].map((result) => attempt(0, 0, result));
  assert.deepEqual([usedIn(refused, 7), usedIn([...refused, attempt(0, 0, "stopped")], 7)], [0, 7], "a refusal costs nothing, but a call that was stopped may have");
});

test("TODO 2: with saved replies, a free day has room for three reports too", async () => {
  await db.delete(reportsTable);
  await fillLibrary(db);
  const reports = new Reports(db, steps), REVIEW = "Write a review of November: late parcels, returned lamps, and what customers wish for.";
  const deps = { library: libraryIn(db, savedEmbed(), savedScore()), limit: limitIn(db), window: 20_000, today: () => DAY, reports, sendMail: async () => {}, askModel: savedModel(), ...savedReporters() };
  const seen: string[] = [];
  for (let n = 1; n <= 3; n++) {
    const { status } = await orderReport(deps, `saved-${n}`, mia, REVIEW, null);
    if (status !== "queued") { seen.push(status); continue; }
    const envelope = new Envelope(5000, () => {});
    seen.push(await runReport(deps, envelope, (await reports.take("worker"))!));
    envelope.end("test");
  }
  assert.deepEqual(seen, ["done", "done", "done"]);
  const [[, , total]] = (await used()) as [[string, string, number]];
  assert(total > 10_000 && total < 30_000, `${total} tokens`);
});

test("TODO 2: who leaves pays for a call that was running, and not for a refusal", async () => {
  const leaving = async (askModel: AskModel) => {
    await db.delete(usage);
    const envelope = new Envelope(5000, () => {});
    setTimeout(() => envelope.stop("cancelled"), 30);
    const result = await createBrief({ library: libraryOf(documents), limit: limitIn(db), askModel, window: 20_000, today: () => DAY }, envelope, mia, QUESTION).finally(() => envelope.end("test"));
    assert.deepEqual(result, { status: "stopped", reason: "cancelled" });
    return (await used())[0]![2] as number;
  };
  const until = (signal: AbortSignal) => new Promise((next) => signal.addEventListener("abort", () => setTimeout(next, 5)));
  assert.equal(await leaving(async (_q, _d, signal, report) => { report(attempt(0, 0, "http 429")); await until(signal); throw new Error("no answer"); }), 0);
  assert(await leaving(async (_q, _d, signal, report) => { report(attempt(0, 0, "http 429")); await until(signal); report(attempt(0, 0, "stopped")); throw new Error("no answer"); }) > 1000);
});

test("TODO 2: if the request ends while we reserve, the tokens go back", async () => {
  const real = limitIn(db), slow = { ...real, reserve: async (...given: Parameters<typeof real.reserve>) => { await sleep(60); return real.reserve(...given); } };
  await assert.rejects(brief(answers(), { limit: slow, deadline: 30 }));
  await sleep(100);
  assert.deepEqual(await used(), [["mia", DAY, 0]]);
});

test("TODO 2: the assistant reserves for every step, and stops when the day is used up", async () => {
  const run = async (free: number, results: Attempt["result"][] = []) => {
    await db.delete(usage);
    let calls = 0;
    const nextStep = async (_talk: unknown, _signal: AbortSignal, report: (one: Attempt) => void) => {
      report(attempt(3000, 100, results[calls++]));
      if (results.length) throw new Error("no model");
      return { text: "", calls: [{ id: `c${calls}`, name: "read_document", args: { id: "D1" } }] };
    };
    const envelope = new Envelope(5000, () => {}), tracker = { list: async () => [], create: async () => "", offers: async () => [], use: async () => "" };
    const result = await draftTasks({ library: libraryOf(documents), limit: limitIn(db, { free, pro: free }), window: 20_000, today: () => DAY, nextStep, drafts: new Drafts(db), tracker }, envelope, mia, "Draft tasks.").finally(() => envelope.end("test"));
    return { calls, result, used: (await used())[0]?.[2] };
  };
  const { calls, result } = await run(10_000);
  assert(calls >= 2 && calls <= 3, `${calls} steps`);
  assert.deepEqual(result, { status: "failed" });
  assert.deepEqual(await run(1000), { calls: 0, result: { status: "refused", reason: "daily limit" }, used: undefined });
  assert.equal((await run(10_000, ["http 500"])).used, 0, "a failure is our fault");
});
