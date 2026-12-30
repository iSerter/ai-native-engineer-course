import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, test } from "node:test";
import { draftTasks, MAX_STEPS, type NextStep } from "../src/assistant.ts";
import { documents, people } from "../src/data.ts";
import { openDatabase } from "../src/db/open.ts";
import { Drafts } from "../src/drafts.ts";
import { Envelope, type RequestRecord } from "../src/envelope.ts";
import type { Talk } from "../src/llm/types.ts";
import { savedSteps } from "../src/models.ts";
import { libraryOf } from "../src/library.ts";
import { noLimit } from "../src/limit.ts";
import { APPROVED } from "../src/tools/approved.ts";
import { threeADay } from "./three.ts";
import type { Tracker } from "../src/tracker.ts";

const mia = people.find((one) => one.id === "mia")!, REQUEST = "Read our documents and draft every task that is worth doing.";
const { db, close } = await openDatabase();
after(close);
async function assist(nextStep: NextStep, { limit = noLimit, deadline = 1000, window = 20_000, request = REQUEST } = {}) {
  const records: RequestRecord[] = [], envelope = new Envelope(deadline, (record) => records.push(record)), talks: Talk[] = [];
  const spy: NextStep = (talk, signal, report) => { talks.push(structuredClone(talk)); return nextStep(talk, signal, report); };
  const drafts = new Drafts(db), tracker: Tracker = { list: async () => ["Find out why floor lamps arrive late"], create: async () => assert.fail("only a person can create tasks"), offers: async () => APPROVED, use: async () => "" };
  const result = await draftTasks({ drafts, tracker, library: libraryOf(documents), limit, window, today: () => "2026-12-30", nextStep: spy }, envelope, mia, request);
  envelope.end(result.status);
  return { result, talks, limit, drafts, record: records[0]! };
}
const read = { id: "r", name: "read_document", args: { id: "D1" } };
const draft = { id: "d", name: "draft_task", args: { title: "Find out why lamps arrive late", document: "D1", quote: "41 of 180 messages" } };

test("a real run looks at the tasks we have, and drafts three new ones", async () => {
  const { result, talks, record, drafts } = await assist(savedSteps());
  assert(result.status === "done");
  assert.equal(result.complete, true);
  assert.equal(result.drafts.length, 3);
  assert((await Promise.all(result.drafts.map((one) => drafts.find(mia, one.id)))).every(Boolean), "they are saved, so that Mia can confirm them");
  assert.match(JSON.stringify(talks.at(-1)), /Find out why floor lamps arrive late/);
  assert.doesNotMatch(JSON.stringify(talks), /carrier|5,400/);
  assert(record.tools.every((one) => one.result === "ok"));
  assert.match(record.version!, /^[0-9a-f]{8}$/);
  assert.doesNotMatch(JSON.stringify(record), /D3|shade/);
});

test("the model gets all earlier steps, and an answer to every call", async () => {
  const steps = [{ text: "Let me look.", calls: [read, { ...read, id: "x", name: "nothing" }] }, { text: "", calls: [draft] }, { text: "Done.", calls: [] }];
  const { talks } = await assist(async (talk) => steps[talk.steps.length]!);
  assert.deepEqual(talks.map((talk) => talk.steps.length), [0, 1, 2]);
  assert.deepEqual(talks[2]!.steps[0]!.results.map((one) => [one.id, one.error]), [["r", false], ["x", true]]);
  assert.deepEqual(talks[2]!.steps.map((step) => step.text), ["Let me look.", ""]);
});

test("a model that never stops is stopped, and its drafts are kept", async () => {
  const { result, talks } = await assist(async () => ({ text: "", calls: [read] }));
  assert.equal(talks.length, MAX_STEPS);
  assert.equal(result.status, "failed");
  const full = await assist(async () => ({ text: "", calls: [read] }), { window: 3_500 });
  assert(full.talks.length > 0 && full.talks.length < MAX_STEPS, "the conversation has to fit into the window");
});

test("when time is up or no model answers, the drafts are kept", async () => {
  const late = await assist(async (talk) => (talk.steps.length === 0 ? { text: "", calls: [draft] } : new Promise(() => {})), { deadline: 100 });
  assert(late.result.status === "done" && !late.result.complete);
  assert.equal(late.result.drafts.length, 1);
  const down = await assist(async (talk) => { if (talk.steps.length === 0) return { text: "", calls: [draft] }; throw new Error("no model"); });
  assert(down.result.status === "done" && !down.result.complete);
});

test("it counts towards the daily limit, but not if we failed", async () => {
  const limit = threeADay(), nothing: NextStep = async () => ({ text: "There is nothing to do.", calls: [] });
  const broken: NextStep = async () => { throw new Error("no model"); };
  for (let n = 0; n < 5; n++) assert.equal((await assist(broken, { limit })).result.status, "failed");
  for (let n = 0; n < 3; n++) assert.deepEqual((await assist(nothing, { limit })).result, { status: "done", drafts: [], complete: true });
  assert.deepEqual((await assist(nothing, { limit })).result, { status: "refused", reason: "daily limit" });
});

test("there are saved steps for one request only", async () => {
  assert.equal(JSON.parse(readFileSync(new URL("../replies/assistant.json", import.meta.url), "utf8")).request, REQUEST);
  assert.equal((await assist(savedSteps(), { request: "Do something else." })).result.status, "failed");
});
