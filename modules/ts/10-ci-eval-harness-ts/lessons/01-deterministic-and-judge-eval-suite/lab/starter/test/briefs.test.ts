import assert from "node:assert/strict";
import { after, test } from "node:test";
import { eq } from "drizzle-orm";
import type { Result, Sentence } from "../src/brief.ts";
import { Briefs, changeBrief, readChange, type Change } from "../src/briefs.ts";
import { people } from "../src/data.ts";
import { briefVersions } from "../src/db/schema.ts";
import { openDatabase } from "../src/db/open.ts";

const { db, close } = await openDatabase(), briefs = new Briefs(db), [mia, omar] = people as [(typeof people)[0], (typeof people)[0]];
after(close);
const text = "41 of 180 messages were about late parcels.", library = { find: async () => ({ id: "D1", team: "support", title: "Messages", text }) } as never;
const point = (n: number, claim: string): Sentence => ({ n, claim, document: "D1", quote: "41 of 180 messages", unknown: [], was: null });
let count = 0;
async function saved(...claims: string[]) {
  const id = `brief-${++count}`;
  await briefs.save(mia, id, "Why?", { status: "done", text: "", points: claims.map((claim, n) => point(n, claim)), sources: ["D1"], missing: ["a price"], notRead: [], partial: false, dropped: [point(9, "a secret")] } satisfies Result);
  return { id, change: (change: Change, who = mia) => changeBrief({ briefs, library }, who, id, change), now: async () => (await briefs.find(mia, id))!, rows: async () => (await db.select().from(briefVersions).where(eq(briefVersions.brief, id))).length };
}

test("a finished brief is saved, and only its own person finds it", async () => {
  const { id, now } = await saved("A", "B");
  assert.deepEqual(await now(), { id, question: "Why?", status: "done", text: "A [D1]. B [D1].", points: [point(0, "A"), point(1, "B")], sources: ["D1"], missing: ["a price"], notRead: [], partial: false, version: 1, canUndo: false });
  assert.deepEqual([await briefs.find(omar, id), await briefs.find(mia, "other")], [null, null]);
});
test("characters that PostgreSQL refuses don't cost us the brief", async () => {
  const { now } = await saved("A\0B \ud83d");
  assert.equal((await now()).points[0]!.claim, "AB \ufffd");
});
test("TODO 3: a changed sentence keeps its quote and what Atlas wrote, and its numbers are checked again", async () => {
  const { change, now } = await saved("Many were late", "B");
  const first = await change({ version: 1, n: 0, claim: "22% were late" });
  assert.equal(first.status, "saved");
  assert.deepEqual((await now()).points, [{ ...point(0, "22% were late"), unknown: ["22"], was: "Many were late" }, point(1, "B")]);
  await change({ version: 2, n: 0, claim: "41 were late" });
  assert.deepEqual((await now()).points[0], { ...point(0, "41 were late"), was: "Many were late" }, "still what Atlas wrote, not the change before");
  await change({ version: 3, n: 0, claim: "Many were late" });
  assert.equal((await now()).points[0]!.was, null, "the same words as Atlas are not a change");
});
test("TODO 3: without the document, we say nothing about its numbers", async () => {
  const { id, now } = await saved("Many were late");
  await changeBrief({ briefs, library: { find: async () => null } as never }, mia, id, { version: 1, n: 0, claim: "41 were late" });
  assert.deepEqual((await now()).points[0], { ...point(0, "41 were late"), was: "Many were late" });
});
test("TODO 3: a removed sentence is gone, and the others keep their numbers", async () => {
  const { change, now } = await saved("A", "B", "C");
  await change({ version: 1, n: 1, claim: null });
  assert.deepEqual([(await now()).text, (await now()).points.map((one) => one.n)], ["A [D1]. C [D1].", [0, 2]]);
  assert.equal((await change({ version: 2, n: 1, claim: "again" })).status, "not found");
});
test("TODO 3: nothing is overwritten: each change is a version of its own", async () => {
  const { change, rows, now } = await saved("A");
  await change({ version: 1, n: 0, claim: "B" });
  await change({ version: 2, n: 0, claim: "C" });
  assert.deepEqual([await rows(), (await now()).version, (await now()).text], [3, 3, "C [D1]."]);
});
test("TODO 3: undo goes back step by step, until it is what Atlas wrote", async () => {
  const { change, now, rows } = await saved("A", "X");
  await change({ version: 1, n: 0, claim: "B" });
  await change({ version: 2, n: 1, claim: null });
  const seen = [(await now()).text];
  for (const version of [3, 4]) { assert.equal((await change({ version, undo: true })).status, "saved"); seen.push((await now()).text); }
  assert.deepEqual(seen, ["B [D1].", "B [D1]. X [D1].", "A [D1]. X [D1]."]);
  assert.deepEqual([(await now()).canUndo, (await now()).points[0]!.was, await rows()], [false, null, 5], "undo adds versions too");
  assert.equal((await change({ version: 5, undo: true })).status, "saved");
  assert.equal(await rows(), 5, "there is nothing more to take back");
});
test("TODO 3: after an undo, a new change can be taken back too", async () => {
  const { change, now } = await saved("A");
  await change({ version: 1, n: 0, claim: "B" });
  await change({ version: 2, undo: true });
  await change({ version: 3, n: 0, claim: "C" });
  await change({ version: 4, undo: true });
  assert.deepEqual([(await now()).text, (await now()).canUndo], ["A [D1].", false]);
});
test("TODO 3: a second window with an old version changes nothing, and gets the new one", async () => {
  const { id, change, now } = await saved("A");
  await change({ version: 1, n: 0, claim: "B" });
  for (const old of [{ version: 1, n: 0, claim: "C" }, { version: 1, undo: true }] as Change[]) {
    const answer = await change(old);
    assert.deepEqual([answer.status, "brief" in answer && answer.brief.text], ["changed elsewhere", "B [D1]."]);
  }
  assert.equal(await briefs.add(id, 1, [point(0, "C")]), false, "the database says no, also if both have looked at the same moment");
  assert.equal(await briefs.undo(id, 1), false);
  assert.equal((await now()).text, "B [D1].");
});
test("TODO 3: two changes at the same moment: one is saved, the other one hears about it", async () => {
  const { change, rows } = await saved("A");
  const answers = await Promise.all([change({ version: 1, n: 0, claim: "B" }), change({ version: 1, n: 0, claim: "C" })]);
  assert.deepEqual(answers.map((one) => one.status).sort(), ["changed elsewhere", "saved"]);
  assert.equal(await rows(), 2);
});
test("nobody changes the brief of another person", async () => {
  const { change, now } = await saved("A");
  assert.deepEqual(await change({ version: 1, n: 0, claim: "B" }, omar), { status: "not found" });
  assert.equal((await now()).text, "A [D1].");
});
test("what the page sends is checked", () => {
  assert.deepEqual(readChange({ version: 1, n: 0, claim: " B [D7]", was: "x" }), { version: 1, n: 0, claim: "B" }, "only code writes sources");
  assert.deepEqual(readChange({ version: 1, n: 0, claim: null }), { version: 1, n: 0, claim: null });
  assert.deepEqual(readChange({ version: 1, undo: true, n: 0 }), { version: 1, undo: true });
  for (const bad of [null, {}, { version: "1", undo: true }, { version: 1 }, { version: 1, n: 0 }, { version: 1, n: "0", claim: "B" }, { version: 1, n: 0, claim: " " }, { version: 1, n: 0, claim: "[D1]" }, { version: 1, n: 0, claim: "B".repeat(301) }, { version: 1, undo: "yes" }]) assert.equal(readChange(bad), null, JSON.stringify(bad));
});
