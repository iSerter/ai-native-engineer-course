import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { documents, people } from "../src/data.ts";
import type { Objection } from "../src/draft.ts";
import { Envelope, type RequestRecord } from "../src/envelope.ts";
import { libraryOf } from "../src/library.ts";
import type { AskModel } from "../src/model.ts";
import { reportersFrom, savedReporters, writerInput } from "../src/report-models.ts";
import { createReport, MAX_ROUNDS, type Criticize, type Job, type Write } from "../src/report.ts";
import { DailyLimit } from "../src/rules.ts";
import { seedDocuments } from "../src/seed.ts";

const QUESTION = "What do our customers say about delivery?", mia = people[0]!;
const point = { claim: "Late parcels are common", document: "D1", quote: "41 of 180 messages" };
const askModel: AskModel = async () => ({ points: [point], missing: [] });
const quiet = () => {};
const objection = (statement: string): Objection => ({ statement, why: "D1 does not say so." });

/** Drafts and critiques in the order in which they come. An Error is a model that is down. */
async function run(drafts: (string | Error)[], critiques: (number | Error)[], { limit = new DailyLimit(), ask = askModel } = {}) {
  const lasts: Parameters<Write>[1][] = [], jobs: Job[] = [], read: string[] = [], records: RequestRecord[] = [];
  const next = <T>(list: (T | Error)[], index: number): T => { const one = list[Math.min(index, list.length - 1)]!; if (one instanceof Error) throw one; return one; };
  const write: Write = async (job, last) => { lasts.push(last); jobs.push(job); return next(drafts, lasts.length - 1); };
  const criticize: Criticize = async (_, draft) => { read.push(draft); return Array.from({ length: next(critiques, read.length - 1) }, (__, index) => objection(`${draft} ${index}`)); };
  const envelope = new Envelope(1000, (record) => records.push(record));
  const result = await createReport({ library: libraryOf(documents), limit, askModel: ask, write, criticize, window: 20_000, today: () => "2026-12-30" }, envelope, mia, QUESTION);
  envelope.end(result.status);
  return { result, lasts, jobs, read, record: records[0]! };
}
const text = (result: Awaited<ReturnType<typeof createReport>>) => (assert(result.status === "done"), result.text);

test("a good first draft needs one round", async () => {
  const { result, lasts, jobs, record } = await run(["A [D1]"], [0]);
  assert.deepEqual(result, { status: "done", text: "A [D1]", sources: ["D1"], objections: [], notRead: [], isBrief: false });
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

test("TODO 2: a critic that always finds something gets three rounds", async () => {
  const { result, lasts, read } = await run(["A [D1]"], [1]);
  assert.deepEqual([lasts.length, read.length], [MAX_ROUNDS, MAX_ROUNDS]);
  assert(result.status === "done");
  assert.equal(result.objections.length, 1, "the page can show what the critic still says");
});

test("TODO 2: a draft that code always sends back gets three rounds too, and then the brief goes out", async () => {
  const { result, lasts, read } = await run(["no source"], [0]);
  assert.deepEqual([lasts.length, read.length], [MAX_ROUNDS, 0]);
  assert(result.status === "done");
  assert.deepEqual([result.isBrief, result.text], [true, "Late parcels are common [D1]."]);
});

test("TODO 3: the best draft goes out, not the last one", async () => {
  const { result } = await run(["A [D1]", "B [D1]", "C [D1]"], [3, 1, 2]);
  assert.equal(text(result), "B [D1]");
  assert(result.status === "done" && result.objections.length === 1, "with its own objections");
  assert.equal(text((await run(["A [D1]", "B [D1]", "no source"], [2, 1])).result), "B [D1]", "a draft that no critic has read is never the best");
  assert.equal(text((await run(["A [D1]", "B [D1]", "C [D1]"], [1, 1, 1])).result), "A [D1]", "with the same number, the first one stays");
});

test("TODO 3: when a model goes down in round 2, the draft of round 1 is still there", async () => {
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
  assert.equal(reports.length, 4);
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
