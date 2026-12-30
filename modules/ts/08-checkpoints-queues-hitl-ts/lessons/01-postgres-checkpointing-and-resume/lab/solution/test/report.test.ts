import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, test } from "node:test";
import { documents, people } from "../src/data.ts";
import type { Objection } from "../src/draft.ts";
import { Envelope, type RequestRecord } from "../src/envelope.ts";
import { libraryOf } from "../src/library.ts";
import type { AskModel } from "../src/model.ts";
import { reportersFrom, savedReporters, writerInput } from "../src/report-models.ts";
import { createReport, MAX_ROUNDS, lookUp, type Criticize, type Job, type Plan, type Write } from "../src/report.ts";
import { DailyLimit } from "../src/rules.ts";
import { openDatabase } from "../src/db/open.ts";
import { Reports } from "../src/reports.ts";
import { NoUsableReply } from "../src/llm/call.ts";
import { getEventListeners } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import { seedDocuments } from "../src/seed.ts";

const QUESTION = "What do our customers say about delivery?", mia = people[0]!;
const point = { claim: "Late parcels are common", document: "D1", quote: "41 of 180 messages" };
const askModel: AskModel = async () => ({ points: [point], missing: [] });
const quiet = () => {};
const objection = (statement: string): Objection => ({ statement, why: "D1 does not say so." });

const { db, steps, close } = await openDatabase(), reports = new Reports(db, steps);
after(close);

/** Drafts and critiques in the order in which they come. An Error is a model that is down. */
async function run(drafts: (string | Error)[], critiques: (number | Error)[], { limit = new DailyLimit(), ask = askModel, parts = [QUESTION] as string[] | Error, library = libraryOf(documents), deadline = 1000 } = {}) {
  const lasts: Parameters<Write>[1][] = [], jobs: Job[] = [], read: string[] = [], records: RequestRecord[] = [];
  const next = <T>(list: (T | Error)[], index: number): T => { const one = list[Math.min(index, list.length - 1)]!; if (one instanceof Error) throw one; return one; };
  const write: Write = async (job, last) => { lasts.push(last); jobs.push(job); return next(drafts, lasts.length - 1); };
  const criticize: Criticize = async (_, draft) => { read.push(draft); return Array.from({ length: next(critiques, read.length - 1) }, (__, index) => objection(`${draft} ${index}`)); };
  const plan: Plan = async () => { if (parts instanceof Error) throw parts; return parts; };
  const envelope = new Envelope(deadline, (record) => records.push(record));
  const result = await createReport({ library, limit, askModel: ask, plan, write, criticize, reports, window: 20_000, today: () => "2026-12-30" }, envelope, mia, QUESTION);
  envelope.end(result.status);
  return { result, lasts, jobs, read, record: records[0]! };
}
const text = (result: Awaited<ReturnType<typeof createReport>>) => (assert(result.status === "done"), result.text);

test("a good first draft needs one round", async () => {
  const { result, lasts, jobs, record } = await run(["A [D1]"], [0]);
  assert.deepEqual(result, { status: "done", text: "A [D1]", sources: ["D1"], objections: [], notRead: [], isBrief: false, parts: [{ question: QUESTION, status: "found" }] });
  assert.deepEqual(lasts, [null]);
  assert.deepEqual(jobs[0]!.documents.map((one) => one.id), ["D1"], "the writer gets the documents that the brief has quoted");
  assert.deepEqual(record.rounds, ["ok"]);
});

test("the writer gets its last draft and what was wrong with it", async () => {
  const { result, lasts, record } = await run(["A [D1]", "B [D1]"], [2, 0]);
  assert.equal(text(result), "B [D1]");
  assert.equal(lasts[1]!.draft, "A [D1]");
  assert.equal(lasts[1]!.problems.length, 2);
  assert.match(lasts[1]!.problems[0]!, /"A \[D1\] 0" .*D1 does not say so/);
  assert.deepEqual(record.rounds, ["critic: 2", "ok"]);
});

test("the critic reads only drafts that code has nothing against", async () => {
  const { result, lasts, read, record } = await run(["no source", "B [D1]"], [0]);
  assert.equal(text(result), "B [D1]");
  assert.deepEqual(read, ["B [D1]"]);
  assert.match(lasts[1]!.problems.join(), /source/);
  assert.deepEqual(record.rounds, ["check: 1", "ok"]);
});

test("a critic that always finds something gets three rounds", async () => {
  const { result, lasts, read } = await run(["A [D1]"], [1]);
  assert.deepEqual([lasts.length, read.length], [MAX_ROUNDS, MAX_ROUNDS]);
  assert(result.status === "done");
  assert.equal(result.objections.length, 1, "the page can show what the critic still says");
});

test("a draft that code always sends back gets three rounds too, and then the brief goes out", async () => {
  const { result, lasts, read } = await run(["no source"], [0]);
  assert.deepEqual([lasts.length, read.length], [MAX_ROUNDS, 0]);
  assert(result.status === "done");
  assert.deepEqual([result.isBrief, result.text], [true, "Late parcels are common [D1]."]);
});

test("the best draft goes out, not the last one", async () => {
  const { result } = await run(["A [D1]", "B [D1]", "C [D1]"], [3, 1, 2]);
  assert.equal(text(result), "B [D1]");
  assert(result.status === "done" && result.objections.length === 1, "with its own objections");
  assert.equal(text((await run(["A [D1]", "B [D1]", "no source"], [2, 1])).result), "B [D1]", "a draft that no critic has read is never the best");
  assert.equal(text((await run(["A [D1]", "B [D1]", "C [D1]"], [1, 1, 1])).result), "A [D1]", "with the same number, the first one stays");
});

test("when a model goes down in round 2, the draft of round 1 is still there", async () => {
  const down = new Error("no model gave a usable answer");
  for (const [drafts, critiques] of [[["A [D1]", down], [1]], [["A [D1]", "B [D1]"], [1, down]]] as [(string | Error)[], (number | Error)[]][]) {
    const { result, record } = await run(drafts, critiques);
    assert.equal(text(result), "A [D1]");
    assert.deepEqual(record.rounds, ["critic: 1", "stopped: no model gave a usable answer"]);
  }
});

test("the report lists only the sources that it names", async () => {
  const saturday = { claim: "One wants a delivery on Saturdays", document: "D2", quote: "asked for a delivery on Saturdays" }, ask: AskModel = async () => ({ points: [point, saturday], missing: [] });
  const { result, jobs } = await run(["B [D2]"], [0], { ask });
  assert.deepEqual(jobs[0]!.documents.map((one) => one.id), ["D1", "D2"]);
  assert(result.status === "done");
  assert.deepEqual(result.sources, ["D2"]);
});

test("without any checked draft, the brief goes out", async () => {
  const down = new Error("no model gave a usable answer");
  for (const { result } of [await run([down], [0]), await run(["A [D1]"], [down])]) assert(result.status === "done" && result.isBrief && result.text === "Late parcels are common [D1].");
});

test("without a brief there is no report, and a report counts as one brief", async () => {
  const none = await run(["A [D1]"], [0], { ask: async () => ({ points: [], missing: ["everything"] }) });
  assert.equal(none.result.status, "nothing found");
  assert.equal(none.lasts.length, 0);
  const limit = new DailyLimit();
  for (let i = 0; i < 3; i++) assert.equal((await run(["A [D1]"], [0], { limit })).result.status, "done");
  assert.equal((await run(["A [D1]"], [0], { limit })).result.status, "refused");
});

test("the saved replies of a real writer and a real critic lead to a report without objections", async () => {
  const { reports } = JSON.parse(readFileSync(new URL("../replies/reports.json", import.meta.url), "utf8")), all = seedDocuments();
  assert.equal(reports.length, 8);
  for (const { question, documents: ids, rounds } of reports) {
    const job = { question, documents: ids.map((id: string) => all.find((one) => one.id === id)!) }, { write, criticize } = savedReporters(), never = new AbortController().signal;
    let last: Parameters<Write>[1] = null;
    for (const { report } of rounds) {
      assert.equal(await write(job, last, never, quiet), report);
      last = { draft: report, problems: ["something"] };
    }
    assert.deepEqual(await criticize(job, last!.draft, never, quiet), []);
    await assert.rejects(write(job, last, never, quiet), /no saved draft/);
  }
  await assert.rejects(savedReporters().write({ question: "Is it raining?", documents: [] }, null, new AbortController().signal, quiet), /no saved report/);
});

test("a real model gets the documents without the team, and a critique with invented words is asked for again", async (t) => {
  const bodies: any[] = [], replies = [{ report: "Late parcels were the main complaint [D1]." }, { goes_too_far: [{ statement: "Parcels are always late", why: "D1 does not say so." }] }, { goes_too_far: [{ statement: "Late parcels were the main complaint", why: "D1 does not say so." }] }];
  t.mock.method(globalThis, "fetch", async (_: string, init: RequestInit) => (bodies.push(JSON.parse(String(init.body))), Response.json({ message: { content: JSON.stringify(replies[bodies.length - 1]) }, done: true, done_reason: "stop", prompt_eval_count: 10, eval_count: 5 })));
  const { write, criticize } = reportersFrom([{ provider: "ollama", model: "small", tier: "small", window: 20_000, url: "http://localhost:11434", timeoutMs: 1000 }]);
  const job = { question: QUESTION, documents: [documents[0]!] }, { signal } = new AbortController(), results: string[] = [];
  const draft = await write(job, null, signal, (attempt) => results.push(attempt.result));
  assert.equal(draft, "Late parcels were the main complaint [D1].");
  assert.deepEqual((await criticize(job, draft, signal, (attempt) => results.push(attempt.result))).map((one) => one.statement), ["Late parcels were the main complaint"]);
  assert.deepEqual(results, ["ok", "rejected", "ok"]);
  assert.match(JSON.stringify(bodies[0]), /41 of 180/);
  assert.doesNotMatch(JSON.stringify(bodies), /support/);
  assert.match(writerInput(job, { draft: "A", problems: ["B"] }), /"your_last_draft":"A","problems":\["B"\]/);
});

const DELIVERY = "What late parcels were there in November?", RETURNS = "What returned lamps were there in November?", WISHES = "What do customers wish for in November?", all = [DELIVERY, RETURNS, WISHES];
const cracked = { claim: "Nine shades were cracked", document: "D3", quote: "9 had a cracked shade" }, saturday = { claim: "One wants a delivery on Saturdays", document: "D2", quote: "asked for a delivery on Saturdays" };
const answers: { [part: string]: object[] } = { [DELIVERY]: [point], [RETURNS]: [cracked], [WISHES]: [saturday, point] };
const each = (special: { [part: string]: () => Promise<unknown> } = {}): AskModel => async (question) => (special[question] ? special[question]() : { points: answers[question], missing: [] });
const down = async () => { throw new Error("connection refused"); }, nothing = async () => ({ points: [], missing: ["everything"] }), never = () => new Promise<never>(() => {});

test("all parts are looked up at the same time, and the writer begins when the last one is there", async () => {
  const events: string[] = [], slow: AskModel = async (question) => { events.push("begin"); await sleep(question === DELIVERY ? 200 : 100); events.push("end"); return { points: answers[question], missing: [] }; };
  const started = performance.now(), { result, jobs } = await run(["A [D1]. B [D2]. C [D3]."], [0], { ask: slow, parts: all });
  assert.deepEqual(events.slice(0, 3), ["begin", "begin", "begin"]);
  assert(performance.now() - started < 380, "one after the other would take 400 ms");
  assert(result.status === "done");
  assert.deepEqual(result.parts, all.map((question) => ({ question, status: "found" })), "in the order of the plan, not in the order in which they came");
  assert.equal(jobs.length, 1);
  assert.deepEqual(jobs[0]!.documents.map((one) => one.id), ["D1", "D3", "D2"], "a document that two parts have found is there once");
});

test("a part that fails doesn't take the others with it", async () => {
  const { result, record } = await run(["A [D1]. B [D2]."], [0], { ask: each({ [RETURNS]: down }), parts: all });
  assert(result.status === "done" && !result.isBrief);
  assert.deepEqual(result.parts.map((one) => one.status), ["found", "failed", "found"]);
  assert.deepEqual(record.parts.map((one) => one.outcome).sort(), ["failed", "found", "found"]);
  assert.equal(record.ms.context, undefined, "the parts have their own clocks");
  const library = libraryOf(documents), broken = { ...library, search: async (...given: Parameters<typeof library.search>) => (given[1] === RETURNS ? assert.fail("the database is down") : library.search(...given)) };
  const other = (await run(["A [D1]. B [D2]."], [0], { ask: each(), parts: all, library: broken })).result;
  assert(other.status === "done");
  assert.deepEqual(other.parts.map((one) => one.status), ["found", "failed", "found"], "also if it isn't the model that fails");
});

test("a part that hangs is given up, long before the report is too late", async () => {
  const envelope = new Envelope(2000, () => {}), deps = { library: libraryOf(documents), limit: new DailyLimit(), askModel: each({ [RETURNS]: never }), window: 20_000, today: () => "2026-12-30" };
  const started = performance.now(), finding = await Promise.race([lookUp(deps, envelope, mia, RETURNS, 60), sleep(500)]);
  assert.equal(finding && finding.status, "failed");
  assert(performance.now() - started < 400);
  assert.equal(envelope.stopped, null, "only this part was stopped");
  assert.equal(envelope.parts[0]!.outcome, "failed");
  assert.equal(getEventListeners(envelope.signal, "abort").length, 0, "no listener is left behind");
  envelope.end("test");
});

test("the writer isn't asked about a part that failed, and code says that it is missing", async () => {
  const { result, jobs } = await run(["A [D1]. B [D2]."], [0], { ask: each({ [RETURNS]: down }), parts: all });
  assert.doesNotMatch(jobs[0]!.question, /returned lamps/);
  assert.match(jobs[0]!.question, /late parcels.*customers wish/);
  const [report, gap, ...more] = text(result).split("\n\n");
  assert.equal(report, "A [D1]. B [D2].");
  assert.match(gap!, /could not .*What returned lamps were there in November\?/);
  assert.deepEqual(more, []);
});

test("the writer is never asked for the request itself, because the planner can forget a part", async () => {
  const { jobs } = await run(["A [D1]. B [D2]."], [0], { ask: each(), parts: [DELIVERY, WISHES] });
  assert.equal(jobs[0]!.question, `${DELIVERY} ${WISHES}`);
});

test("a part with a document that was too long to read is not \"nothing found\"", async () => {
  const long = { id: "LONG", team: "support", title: "All returned lamps", text: "lamp ".repeat(5_000) }, library = libraryOf([documents[0]!, long]);
  const { result } = await run(["A [D1]."], [0], { ask: each({ [RETURNS]: nothing }), parts: [DELIVERY, RETURNS], library });
  assert(result.status === "done");
  assert.deepEqual([result.parts[1]!.status, result.notRead], ["failed", ["All returned lamps"]]);
  assert.match(result.text, /Too long to read: All returned lamps$/);
  const limit = new DailyLimit();
  for (let i = 0; i < 4; i++) assert.deepEqual((await run(["A"], [0], { limit, library: libraryOf([long]) })).result, { status: "refused", reason: "too long", notRead: ["All returned lamps"] });
});

test("a part that was cut off is used, and the text says that it may be incomplete", async () => {
  const cut = async () => { throw new NoUsableReply([JSON.stringify(await each()(WISHES, [], new AbortController().signal, () => {}))]); };
  const { result } = await run(["A [D1]. B [D2]."], [0], { ask: each({ [WISHES]: cut }), parts: [DELIVERY, WISHES] });
  assert.equal(text(result), `A [D1]. B [D2].\n\nThis may be incomplete: ${WISHES}`);
});

test("\"nothing found\" and \"failed\" are not the same", async () => {
  const { result } = await run(["A [D1]."], [0], { ask: each({ [RETURNS]: nothing, [WISHES]: down }), parts: all });
  const [, first, second] = text(result).split("\n\n");
  assert.match(first!, /nothing .*returned lamps/);
  assert.match(second!, /could not .*customers wish/);
});

test("the gaps are also there when the briefs go out", async () => {
  const { result } = await run([new Error("no model gave a usable answer")], [0], { ask: each({ [RETURNS]: down }), parts: all });
  assert(result.status === "done" && result.isBrief);
  assert.match(result.text, /^Late parcels are common \[D1\]\. One wants a delivery on Saturdays \[D2\]\. Late parcels/);
  assert.match(result.text, /could not .*returned lamps/);
  assert.deepEqual(result.sources, ["D1", "D2"]);
});

test("without any finding there is no report, and only a failure is given back", async () => {
  const limit = new DailyLimit();
  for (let i = 0; i < 5; i++) assert.equal((await run(["A"], [0], { limit, ask: each({ [DELIVERY]: down, [RETURNS]: nothing }), parts: [DELIVERY, RETURNS] })).result.status, "failed");
  for (let i = 0; i < 3; i++) assert.equal((await run(["A"], [0], { limit, ask: nothing })).result.status, "nothing found");
  assert.equal((await run(["A"], [0], { limit })).result.status, "refused");
  const other = new DailyLimit();
  for (let i = 0; i < 4; i++) assert.deepEqual((await run(["A"], [0], { limit: other, ask: each({ [DELIVERY]: never }), parts: [DELIVERY], deadline: 60 })).result, { status: "stopped", reason: "too late" });
});

test("three parts count as one brief", async () => {
  const limit = new DailyLimit();
  for (let i = 0; i < 3; i++) assert.equal((await run(["A [D1]."], [0], { limit, ask: each(), parts: all })).result.status, "done");
  assert.equal((await run(["A [D1]."], [0], { limit, ask: each(), parts: all })).result.status, "refused");
});

test("a team without documents gets 'nothing found', and nobody hides a document that was too long to read", async () => {
  assert.equal((await run(["A"], [0], { library: libraryOf([]) })).result.status, "nothing found");
  const long = { id: "LONG", team: "support", title: "All mails", text: "parcel ".repeat(3_000) }, { result } = await run(["A [D1]"], [0], { library: libraryOf([documents[0]!, long]) });
  assert(result.status === "done");
  assert.deepEqual(result.notRead, ["All mails"]);
});

test("a person who leaves has used up a report, because the models have worked for them", async () => {
  const limit = new DailyLimit(), deps = { library: libraryOf(documents), limit, askModel: never, plan: async () => [DELIVERY], write: never, criticize: never, reports, window: 20_000, today: () => "2026-12-30" };
  for (let i = 0; i < 3; i++) {
    const envelope = new Envelope(1000, () => {}), work = createReport(deps, envelope, mia, QUESTION);
    await sleep(20);
    envelope.stop("cancelled");
    assert.deepEqual(await work, { status: "stopped", reason: "cancelled" });
    envelope.end("test");
  }
  assert.equal(limit.reserve(mia, "2026-12-30"), false);
});

test("a plan with more than three questions is asked for again, so that no topic gets lost in silence", async (t) => {
  const plans = [["a", "b", "c", "d"], ["a and b", "c", "d"]], results: string[] = [];
  t.mock.method(globalThis, "fetch", async () => Response.json({ message: { content: JSON.stringify({ questions: plans[results.length] }) }, done: true, done_reason: "stop", prompt_eval_count: 10, eval_count: 5 }));
  const { plan } = reportersFrom([{ provider: "ollama", model: "small", tier: "small", window: 20_000, url: "http://localhost:11434", timeoutMs: 1000 }]);
  assert.deepEqual(await plan("a, b, c and d", new AbortController().signal, (attempt) => results.push(attempt.result)), plans[1]);
  assert.deepEqual(results, ["rejected", "ok"]);
});

test("without a plan, the request is the only part and the text says so, and the same question isn't asked twice", async () => {
  assert.match(text((await run(["A [D1]"], [0], { parts: new Error("the planner is down") })).result), /^A \[D1\]\n\nWe could not split the request/);
  const twice = (await run(["A [D1]"], [0], { ask: each(), parts: [DELIVERY, DELIVERY] })).result;
  assert(twice.status === "done" && twice.parts.length === 1);
});

test("a real run: the planner makes three questions out of the review, and the report has all of them", async () => {
  const { plan } = savedReporters(), quiet = () => {}, { signal } = new AbortController();
  assert.deepEqual(await plan("Write a review of November: late parcels, returned lamps, and what customers wish for.", signal, quiet), all);
  await assert.rejects(plan("Is it raining?", signal, quiet), /no saved plan/);
});
