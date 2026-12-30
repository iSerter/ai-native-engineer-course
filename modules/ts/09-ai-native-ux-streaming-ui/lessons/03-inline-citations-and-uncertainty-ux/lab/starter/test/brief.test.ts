import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createBrief as run, type Deps } from "../src/brief.ts";
import { documents, people, type Document, type Person } from "../src/data.ts";
import { Envelope } from "../src/envelope.ts";
import { promptFor, type AskModel } from "../src/model.ts";
import { libraryOf, type Library } from "../src/library.ts";
import { seedDocuments } from "../src/seed.ts";
import { savedModel } from "../src/models.ts";
import { DailyLimit, quoteIn, readableBy } from "../src/rules.ts";

const mia = people.find((one) => one.id === "mia")!, omar = people.find((one) => one.id === "omar")!;
async function createBrief(deps: Deps, person: Person, question: string) {
  const envelope = new Envelope(1000, () => {});
  try { return await run(deps, envelope, person, question); } finally { envelope.end("test"); }
}
const QUESTION = "What do our customers say about delivery?";
/** The documents that the search found when the replies were saved. */
const { replies } = JSON.parse(readFileSync(new URL("../replies/briefs.json", import.meta.url), "utf8")) as { replies: { question: string; documents: string[] }[] };
const asSaved: Library = { find: async () => null, search: async (_, question) => replies.find((one) => one.question === question)!.documents.map((id) => seedDocuments().find((one) => one.id === id)!) };
const deps = (askModel: AskModel, limit = new DailyLimit()): Deps => ({ library: libraryOf(documents), limit, askModel, window: 20_000, today: () => "2026-12-30" });
const good = { claim: "Late parcels are common", document: "D1", quote: "41 of 180 messages" };
const says = (...points: unknown[]): AskModel => async () => ({ points, missing: [] });

test("a person can read the documents of their own team", () => {
  assert.deepEqual(readableBy(mia, documents).map((one) => one.id), ["D1", "D2", "D3"]);
  assert.deepEqual(readableBy(omar, documents).map((one) => one.id), ["D4"]);
});

test("briefs are counted for each person, day and plan", () => {
  const limit = new DailyLimit(), take = (person = mia, day = "2026-12-30") => limit.reserve(person, day);
  assert.deepEqual([take(), take(), take(), take()], [true, true, true, false]);
  assert.equal(take(mia, "2026-12-31"), true, "a new day starts at zero");
  assert.equal(take({ ...mia, id: "ben" }), true, "another person has their own three");
  assert.deepEqual([1, 2, 3, 4].map(() => take(omar)), [true, true, true, true], "pro has more than three");
  limit.giveBack(mia, "2026-12-30");
  assert.deepEqual([take(), take()], [true, false], "one brief given back is one brief");
});

test("a quote must be in the text, word for word", () => {
  const text = "41 of 180 messages. Please don’t share this: it cost $5,400.";
  for (const quote of ["41 of 180", "MESSAGES.  please", "don't share", "cost $5,400"]) assert(quoteIn(quote, text), quote);
  for (const quote of ["", "messages", "1 of 18", "41 of 18", "180 of 41", "it cost $5"]) assert(!quoteIn(quote, text), quote);
});

test("a real reply becomes a brief with its sources", async () => {
  const result = await createBrief({ ...deps(savedModel()), library: asSaved }, mia, QUESTION);
  assert(result.status === "done");
  assert.deepEqual(result.sources, ["D1", "D2"]);
  assert.match(result.text, /\[D1\]\. .*\[D2\]\.$/);
});

test("rule 1: the fourth brief of a day is refused, and no model is called", async () => {
  let calls = 0;
  const all = deps(async () => (calls++, { points: [good], missing: [] }));
  for (let i = 0; i < 3; i++) assert.equal((await createBrief(all, mia, QUESTION)).status, "done");
  assert.deepEqual(await createBrief(all, mia, QUESTION), { status: "refused", reason: "daily limit" });
  assert.equal(calls, 3);
});

test("rule 1: ten requests at the same moment still make three briefs", async () => {
  const all = deps(says(good));
  const results = await Promise.all(Array.from({ length: 10 }, () => createBrief(all, mia, QUESTION)));
  assert.equal(results.filter((one) => one.status === "done").length, 3);
});

test("rule 1: a brief that failed doesn't count", async () => {
  const limit = new DailyLimit();
  for (let i = 0; i < 5; i++) assert.equal((await createBrief(deps(async () => { throw new Error("timeout"); }, limit), mia, QUESTION)).status, "failed");
  assert.equal((await createBrief(deps(says(good), limit), mia, QUESTION)).status, "done");
});

test("rule 2: without documents there is no model call, and no brief is used", async () => {
  const all = { ...deps(async () => assert.fail("the model was called")), library: libraryOf([]) };
  for (let i = 0; i < 4; i++) assert.deepEqual(await createBrief(all, mia, QUESTION), { status: "refused", reason: "no documents" });
});

test("rule 2: the prompt never contains another team's document", async () => {
  let seen: Document[] = [];
  await createBrief(deps(async (_, given) => ((seen = given), { points: [], missing: [] })), mia, "What does the carrier contract say?");
  assert.deepEqual(seen.map((one) => one.id), ["D1", "D2", "D3"]);
  assert.doesNotMatch(promptFor(QUESTION, seen), /5,400|contract/i);
});

test("rule 4: a point without a real quote is dropped", async () => {
  const bad = [{ ...good, quote: "120 of 180 messages" }, { ...good, document: "D2" }, { ...good, document: "D4", quote: "leave our carrier in March" }];
  const result = await createBrief(deps(says(good, ...bad)), mia, QUESTION);
  assert(result.status === "done");
  assert.equal(result.text, "Late parcels are common [D1].");
  assert.equal(result.dropped.length, 3);
});

test("TODO 2: each sentence comes with its quote, and with the numbers that its document doesn't have", async () => {
  const quote = "41 of 180 messages", point = { claim: "41 late parcels, about 23%", document: "D1", quote }, result = await createBrief(deps(async () => ({ points: [point], missing: [] })), mia, QUESTION);
  assert(result.status === "done");
  assert.deepEqual(result.points, [{ ...point, n: 0, unknown: ["23"], was: null }]);
});
test("rule 4: only code writes sources", async () => {
  const result = await createBrief(deps(says({ ...good, claim: "Parcels are late [D4]." }, { ...good, claim: "[D4]" })), mia, QUESTION);
  assert(result.status === "done");
  assert.equal(result.text, "Parcels are late [D1].");
});

test("at most four points", async () => {
  const four = await createBrief(deps(says(good, good, good, good)), mia, QUESTION);
  assert(four.status === "done");
  assert.equal(four.text.match(/\[D1\]/g)?.length, 4);
  assert.deepEqual(await createBrief(deps(says(good, good, good, good, good)), mia, QUESTION), { status: "failed", reason: "the reply broke the contract" });
});

test("a reply with the wrong shape is a failure, not a crash, and doesn't count", async () => {
  const limit = new DailyLimit();
  for (const reply of [null, "sorry", {}, { points: [good] }, { points: "none", missing: [] }, { points: [null], missing: [] }, { points: [{ ...good, quote: 7 }], missing: [] }, { points: [good], missing: [null] }])
    assert.equal((await createBrief(deps(async () => reply, limit), mia, QUESTION)).status, "failed", JSON.stringify(reply));
  assert.equal((await createBrief(deps(says(good), limit), mia, QUESTION)).status, "done", "none of them used up a brief");
});

test("what the documents don't say is told to the reader, without a source", async () => {
  const cost = await createBrief({ ...deps(savedModel()), library: asSaved }, mia, "What do late parcels cost us, and what are we doing about it?");
  assert(cost.status === "done");
  assert(cost.missing!.length > 0);
  assert.equal((await createBrief(deps(says()), mia, "Anything?")).status, "nothing found");
});
