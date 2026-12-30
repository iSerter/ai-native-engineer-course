/** What createBrief tells the page while it works. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { createBrief, type Deps, type Running } from "../src/brief.ts";
import { documents, people } from "../src/data.ts";
import { Envelope } from "../src/envelope.ts";
import { libraryOf } from "../src/library.ts";
import type { AskModel } from "../src/model.ts";
import { savedModel, slowly, stumbling } from "../src/models.ts";
import { DailyLimit } from "../src/rules.ts";

const mia = people[0]!, QUESTION = "What do our customers say about delivery?";
const LATE = { claim: "Late parcels are common", document: "D1", quote: "41 of 180 messages" };
const SATURDAY = { claim: "One wants a delivery on Saturdays", document: "D2", quote: "asked for a delivery on Saturdays" };
const FALSE = { claim: "Everybody is happy", document: "D1", quote: "everybody is very happy" };
const late = "Late parcels are common [D1].", saturday = "One wants a delivery on Saturdays [D2].";
const json = (...points: object[]) => JSON.stringify({ points, missing: [] });

/** A model that writes these replies letter by letter. The last one is the answer. */
const writes = (...replies: string[]): AskModel => async (_question, _documents, _signal, _report, onText) => {
  replies.forEach((reply, index) => { for (let end = 0; end <= reply.length; end++) onText?.(reply.slice(0, end), index + 1); });
  return JSON.parse(replies.at(-1)!);
};
async function watch(askModel: AskModel, given: Partial<Deps> = {}, envelope = new Envelope(2_000, () => {})) {
  const states: Running[] = [];
  const result = await createBrief({ library: libraryOf(documents), limit: new DailyLimit(), askModel, window: 20_000, today: () => "2026-12-30", ...given }, envelope, mia, QUESTION, (now) => states.push(now));
  envelope.end("");
  return { states, result, texts: [...new Set(states.map((one) => one.text))] };
}

test("the page hears about the search first, and then which documents the model reads", async () => {
  const { states } = await watch(writes(json(LATE)));
  assert.deepEqual(states.slice(0, 2), [
    { status: "running", step: "search", documents: [], text: "", attempt: 1 },
    { status: "running", step: "write", documents: ["Customer messages, November", "Call notes, week 47", "Returns, November"], text: "", attempt: 1 },
  ]);
});
test("TODO 2: a point appears as soon as it is complete", async () => {
  const { texts, result } = await watch(writes(json(LATE, SATURDAY)));
  assert.deepEqual(texts, ["", late, `${late} ${saturday}`]);
  assert.equal(result.status === "done" && result.text, texts.at(-1), "the last text and the result are the same");
});
test("TODO 2: every state is a whole one, and not only the news", async () => {
  const { states } = await watch(writes(json(LATE, SATURDAY)));
  const last = states.at(-1)!;
  assert.deepEqual([last.status, last.step, last.documents.length, last.text], ["running", "write", 3, `${late} ${saturday}`]);
});
test("TODO 2: a point with a false quote never reaches the page", async () => {
  const { states, texts } = await watch(writes(json(LATE, FALSE, SATURDAY)));
  assert.deepEqual(texts, ["", late, `${late} ${saturday}`]);
  assert.doesNotMatch(JSON.stringify(states), /happy/);
});
test("TODO 2: only code writes sources", async () => {
  const { texts } = await watch(writes(json({ ...LATE, claim: "Late parcels are common [D4]." })));
  assert.deepEqual(texts, ["", late]);
});
test("TODO 2: nothing is sent if nothing has changed", async () => {
  assert.equal((await watch(writes(json(LATE, SATURDAY)))).states.length, 4);
});
test("TODO 2: a second reply starts again, and the page hears that it is the second", async () => {
  const { states } = await watch(writes(json(LATE), json(SATURDAY)));
  assert.deepEqual(states.slice(2).map((one) => [one.attempt, one.text]), [[1, late], [2, ""], [2, saturday]]);
});
test("TODO 2: the page also hears about the second reply if the first one had no good point", async () => {
  const { states } = await watch(writes(json(FALSE), json(LATE)));
  assert.deepEqual(states.slice(2).map((one) => [one.attempt, one.text]), [[2, ""], [2, late]]);
});
test("TODO 2: the saved model writes its reply as slowly as a real one, and can stumble", async () => {
  const library = { ...libraryOf(documents), search: async () => ["D2", "D1", "H16", "H20", "H15"].map((id) => documents.find((one) => one.id === id) ?? { id, team: "support", title: id, text: "" }) };
  const started = performance.now(), { states, result } = await watch(stumbling(slowly(savedModel(), 5)), { library }, new Envelope(5_000, () => {}));
  assert.equal(result.status, "done");
  assert(performance.now() - started > 2_500);
  assert.deepEqual([1, 2].map((attempt) => new Set(states.filter((one) => one.attempt === attempt).map((one) => one.text)).size), [5, 5]);
});
test("nothing is sent after the deadline", async () => {
  const states: Running[] = [], envelope = new Envelope(30, () => {});
  let write!: () => void;
  const stubborn: AskModel = (_question, _documents, _signal, _report, onText) => { write = () => onText?.(json(LATE), 1); return new Promise(() => {}); };
  const result = await createBrief({ library: libraryOf(documents), limit: new DailyLimit(), askModel: stubborn, window: 20_000, today: () => "2026-12-30" }, envelope, mia, QUESTION, (now) => states.push(now));
  assert.deepEqual(result, { status: "stopped", reason: "too late" });
  write();
  assert.equal(states.length, 2);
});
test("without a page, nobody asks the model to stream", async () => {
  let heard: unknown = "nothing";
  await createBrief({ library: libraryOf(documents), limit: new DailyLimit(), askModel: async (_q, _d, _s, _r, onText) => { heard = onText; return JSON.parse(json(LATE)); }, window: 20_000, today: () => "2026-12-30" }, new Envelope(500, () => {}), mia, QUESTION);
  assert.equal(heard, undefined);
});
