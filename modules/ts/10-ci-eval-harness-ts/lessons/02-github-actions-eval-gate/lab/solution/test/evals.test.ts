/** The evals judge our briefs, and these tests judge the evals. */
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import type { Result, Sentence as Point } from "../src/brief.ts";
import type { Route } from "../src/llm/types.ts";
import { modelFrom } from "../src/models.ts";
import { cases, documentWith, labels, type Case, type Label } from "../evals/cases.ts";
import { problemsOf } from "../evals/checks.ts";
import { judgeFrom, judgeInput, savedJudge, tooMuch, type Judge, type Vote } from "../evals/judge.ts";
import { briefFor, evaluate, inTurns, replay, savedReplies } from "../evals/run.ts";
import { testJudge } from "../evals/trust.ts";

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

const late: Case = { id: "late", question: "What about parcels?", documents: ["D1", "D2"], cites: ["D1"], why: "" }, nobody: Case = { ...late, id: "nobody", cites: [] };
const point = (document: string): Point => ({ claim: "Many were late", document, quote: "late parcels", n: 0, unknown: [], was: null });
const done = (documents: string[], more = {}): Result => ({ status: "done", text: "", points: documents.map(point), sources: documents, missing: [], notRead: [], partial: false, dropped: [], ...more });
const nothing: Result = { status: "nothing found", missing: [], notRead: [], dropped: [] };
const no = (words: string): Vote => ({ answer: "no", words }), yes: Vote = { answer: "yes", words: "" };
const reply = (claim: string, quote = "late parcels", document = "D1") => ({ points: [{ claim, document, quote }], missing: [] });

test("every case fits together", () => {
  assert.equal(new Set(cases.map((one) => one.id)).size, cases.length);
  for (const { id, documents, cites, why } of cases) {
    assert(why.length > 10, `${id} says why`);
    assert(cites.every((one) => documents.includes(one)), `${id}: the model gets the documents that it needs`);
    assert(documents.every((one) => documentWith(one).team === "support"), `${id}: Mia may read them`);
  }
  assert(cases.filter((one) => one.cites.length === 0).length >= 5, "enough questions without an answer");
});

test("TODO 1: a good brief, and a good \"nothing found\", have no problems", () => {
  assert.deepEqual(problemsOf(late, done(["D1", "D2"])), []);
  assert.deepEqual(problemsOf(nobody, nothing), []);
});
test("TODO 1: an answer that the documents don't have", () => {
  assert.deepEqual(problemsOf(nobody, done(["D1"])), ["the documents don't answer this, but it says something"]);
});
test("TODO 1: every document that the answer needs", () => {
  const both = { ...late, cites: ["D1", "D2"] };
  assert.deepEqual(problemsOf(both, done(["D2"])), ["nothing from D1"]);
  assert.deepEqual(problemsOf(both, nothing), ["nothing from D1", "nothing from D2"]);
});
test("TODO 1: a brief that the app had to save, and a quote that isn't there", () => {
  assert.deepEqual(problemsOf(late, done(["D1"], { partial: true, dropped: [point("D2")] })), ["both replies broke the contract", "a quote isn't in its document"]);
  assert.deepEqual(problemsOf(nobody, { ...nothing, dropped: [point("D2")] }), ["a quote isn't in its document"]);
});
test("TODO 1: no brief at all is a problem, also if there is nothing to find", () => {
  assert.deepEqual(problemsOf(nobody, { status: "failed", reason: "x" }), ["no brief: failed"]);
  assert.deepEqual(problemsOf(late, { status: "stopped", reason: "too late" }), ["no brief: stopped"]);
});

test("TODO 2: only three times no stops a sentence", () => {
  const sentence = "Late parcels were the main complaint.";
  assert.equal(tooMuch(sentence, [no("the main complaint"), no("main"), no("The MAIN complaint.")]), "the main complaint");
  assert.equal(tooMuch(sentence, [no("the main complaint"), yes, no("main")]), null);
  assert.equal(tooMuch(sentence, [yes, yes, yes]), null);
});
test("TODO 2: a no has to name words of the sentence", () => {
  assert.equal(tooMuch("Late parcels were the main complaint.", [no("main"), no("main"), no("it leaves out the month")]), null);
  assert.equal(tooMuch("Late parcels were the main complaint.", [no("main"), no(""), no("main")]), null);
});
test("TODO 2: a vote that is missing is not a yes", () => {
  assert.throws(() => tooMuch("Late parcels.", []), /0 votes/);
  assert.throws(() => tooMuch("Late parcels.", [yes, yes]), /2 votes/);
});

const label = (sentence: string, right: "yes" | "no"): Label => ({ set: "first", question: "", document: "D1", sentence, right, from: "" });
test("TODO 3: both mistakes of a judge are counted on their own", async () => {
  const strict: Judge = async ({ sentence }) => Array.from({ length: 3 }, () => (sentence.startsWith("Stop") ? no("Stop") : yes));
  const trust = await testJudge([label("Stop a", "no"), label("Stop b", "no"), label("Go c", "no"), label("Stop d", "yes"), label("Go e", "yes")], strict);
  assert.deepEqual([trust.bad, trust.good], [{ all: 3, stopped: 2 }, { all: 2, stopped: 1 }]);
  assert.deepEqual(trust.disagree.map(({ sentence, words }) => [sentence, words]), [["Go c", null], ["Stop d", "Stop"]]);
});
test("TODO 3: the saved judge finds every bad sentence, and stops 3 of 39 good ones from real briefs", async () => {
  const of = (set: Label["set"]) => testJudge(labels.filter((one) => one.set === set), savedJudge());
  const [first, later, random] = [await of("first"), await of("later"), await of("random")];
  assert.deepEqual([first.bad, first.good], [{ all: 20, stopped: 20 }, { all: 20, stopped: 0 }]);
  assert.deepEqual([later.bad, later.good], [{ all: 10, stopped: 10 }, { all: 10, stopped: 0 }]);
  assert.deepEqual([random.bad, random.good], [{ all: 1, stopped: 1 }, { all: 39, stopped: 3 }]);
});

test("TODO 1: the judge never reads what code has stopped", async () => {
  const outcome = await evaluate(nobody, replay([reply("Many were late")]), async () => assert.fail("asked"));
  assert.deepEqual([outcome.by, outcome.problems.length], ["code", 1]);
});
test("TODO 2: the judge reads each sentence, together with the question", async () => {
  const asked: unknown[] = [], outcome = await evaluate(late, replay([reply("Late parcels are the main problem")]), async (one) => { asked.push(one); return [no("the main problem"), no("main"), no("main")]; });
  assert.deepEqual(asked, [{ question: late.question, document: "D1", sentence: "Late parcels are the main problem." }]);
  assert.deepEqual(outcome, { id: "late", by: "judge", problems: ['says too much ("the main problem"): Late parcels are the main problem [D1]'], text: "Late parcels are the main problem [D1]." });
});
test("a brief that both have let through", async () => {
  assert.deepEqual(await evaluate(late, replay([reply("Many parcels were late")]), async () => [yes, yes, yes]), { id: "late", by: null, problems: [], text: "Many parcels were late [D1]." });
});
test("if the judge doesn't answer, nobody has judged the brief", async () => {
  assert.deepEqual(await evaluate(late, replay([reply("Many parcels were late")]), async () => { throw new Error("no judge"); }), { id: "late", by: "nobody", problems: ["the judge didn't answer"], text: "Many parcels were late [D1]." });
});
test("TODO 1: a provider that is down says nothing about our prompt, but two bad replies do", async () => {
  globalThis.fetch = (async () => new Response("", { status: 529 })) as typeof fetch;
  assert.equal((await evaluate(late, modelFrom([route]), async () => [])).by, "nobody");
  globalThis.fetch = (async () => answers('{"points":"?"}')) as typeof fetch;
  assert.deepEqual(await evaluate(late, modelFrom([route]), async () => []), { id: "late", by: "code", problems: ["no brief: failed"], text: "failed" });
});

test("a saved run goes through the app again: the second reply counts if the first one was rejected", async () => {
  const long = reply("This sentence has many more words than the twelve words that our contract allows"), result = await briefFor(late, replay([long, reply("Short")]));
  assert(result?.status === "done" && !result.partial);
  assert.equal(result.text, "Short [D1].");
  assert.equal((await briefFor(late, replay([long, long])))?.status, "failed");
  const half = { points: [...reply("Short").points, ...long.points], missing: [] }, saved = await briefFor(late, replay([half, half]));
  assert(saved?.status === "done" && saved.partial, "what was good in a bad reply");
});
test("TODO 1 and TODO 2: 60 of 90 saved briefs are good", async () => {
  const saved = savedReplies(), judge = savedJudge(), counts = [];
  for (const run of [0, 1, 2]) {
    const outcomes = await inTurns(cases, (one) => evaluate(one, replay(saved.cases.find(({ id }) => id === one.id)!.runs[run]!), judge));
    counts.push([null, "code", "judge"].map((by) => outcomes.filter((one) => one.by === by).length));
  }
  assert.deepEqual(counts, [[20, 4, 6], [21, 3, 6], [19, 7, 4]]);
});

const route: Route = { provider: "anthropic", model: "small", tier: "small", window: 20_000, url: "http://judge.test", key: "k", timeoutMs: 1000 };
const answers = (text: string) => Response.json({ content: [{ type: "text", text }], stop_reason: "end_turn", usage: { input_tokens: 1, output_tokens: 1 } });
test("a real judge is asked three times, and sees only this one document", async () => {
  const bodies: string[] = [], one = { question: "What about parcels?", document: "D1", sentence: "Late parcels were common." };
  globalThis.fetch = (async (_url: string, init: RequestInit) => { bodies.push(init.body as string); return answers('{"words":"common","answer":"no"}'); }) as typeof fetch;
  assert.deepEqual(await judgeFrom(route)(one), [no("common"), no("common"), no("common")]);
  assert.equal(bodies.length, 3);
  assert.deepEqual(JSON.parse(judgeInput(one)), { question: one.question, document: { title: documentWith("D1").title, text: documentWith("D1").text }, sentence: one.sentence });
  assert(bodies.every((body) => body.includes("careful colleague") && !body.includes("Call notes")));
});
test("a real judge that is down throws", async () => {
  globalThis.fetch = (async () => new Response("", { status: 500 })) as typeof fetch;
  await assert.rejects(judgeFrom(route)({ question: "", document: "D1", sentence: "x" }));
});
test("a judge without saved votes for a sentence says so", async () => {
  await assert.rejects(savedJudge()({ question: "", document: "D1", sentence: "New." }), /no saved votes for "New\."/);
});
test("never more than four at the same time, and the results keep their order", async () => {
  let now = 0, most = 0;
  const results = await inTurns([5, 1, 4, 2, 3, 1, 2], async (ms) => { most = Math.max(most, ++now); await new Promise((go) => setTimeout(go, ms)); now--; return ms; });
  assert.deepEqual([results, most], [[5, 1, 4, 2, 3, 1, 2], 4]);
});
