import assert from "node:assert/strict";
import { after, test } from "node:test";
import { confirmDraft } from "../src/confirm.ts";
import { documents, people } from "../src/data.ts";
import { openDatabase } from "../src/db/open.ts";
import { drafts as table } from "../src/db/schema.ts";
import { Drafts } from "../src/drafts.ts";
import { libraryOf } from "../src/library.ts";
import { Envelope, type RequestRecord } from "../src/envelope.ts";
import { KEY_MS, NoAnswer, NotConnected, type Tracker } from "../src/tracker.ts";
import { workspace } from "../src/tools/workspace.ts";

const mia = people.find((one) => one.id === "mia")!, omar = people.find((one) => one.id === "omar")!;
const draft = { id: "d1", title: "Find out why lamps arrive late", document: "D1", quote: "41 of 180 messages" };

const { db, close } = await openDatabase();
after(close);

/** A tracker that creates one task for each key. `lost` answers never arrive. */
async function setUp({ lost = 0, error = new NoAnswer("") as Error } = {}) {
  await db.delete(table);
  const drafts = new Drafts(db), tasks: { key: string; team: string; title: string }[] = [];
  await drafts.save(mia, [draft, { ...draft, id: "d2" }]);
  const tracker: Tracker = {
    list: async () => [], offers: async () => [], use: async () => "",
    create: async ({ team }, { title }, key) => {
      await new Promise((next) => setTimeout(next, 5));
      if (!tasks.some((one) => one.key === key)) tasks.push({ key, team, title });
      if (lost-- > 0) throw error;
      return `AT-${tasks.findIndex((one) => one.key === key) + 1}`;
    },
  };
  const records: RequestRecord[] = [], deps = { library: libraryOf(documents), drafts, tracker };
  const click = async (id = "d1", person = mia, changes = {}) => {
    const envelope = new Envelope(1000, (record) => records.push(record));
    try { return await confirmDraft({ ...deps, ...changes }, envelope, person, id); } finally { envelope.end("test"); }
  };
  return { tasks, records, click, drafts };
}

test("a click creates the task, and a second click finds the same one", async () => {
  const { tasks, click, records } = await setUp();
  assert.deepEqual(await click(), { status: "created", task: "AT-1" });
  assert.deepEqual([tasks[0]!.team, tasks[0]!.title], ["support", draft.title]);
  assert.equal(records[0]!.stage, "action");
  tasks.length = 0; // the tracker has forgotten the key
  assert.deepEqual(await click(), { status: "created", task: "AT-1" });
  assert.equal(tasks.length, 0, "our own record comes first");
});

test("two clicks at the same moment create one task", async () => {
  const { tasks, click } = await setUp();
  assert.deepEqual(await Promise.all([click(), click()]), [{ status: "created", task: "AT-1" }, { status: "created", task: "AT-1" }]);
  assert.equal(tasks.length, 1);
});

test("if we don't know what happened, we say so, and the next click is safe", async () => {
  const { tasks, click } = await setUp({ lost: 1 }), first = await click();
  assert(first.status === "unknown");
  assert.match(first.message, /don't know/);
  assert.match(first.message, /again/);
  assert.deepEqual(await click(), { status: "created", task: "AT-1" });
  assert.equal(tasks.length, 1);
});

test("once we have asked, the task may exist, so a changed document doesn't matter any more", async () => {
  const { tasks, click } = await setUp({ lost: 1 });
  assert.equal((await click()).status, "unknown");
  assert.deepEqual(await click("d1", mia, { library: libraryOf([]) }), { status: "created", task: "AT-1" });
  assert.equal(tasks.length, 1);
});

test("when the tracker may have forgotten the key, a person has to look", async () => {
  const { tasks, click, drafts } = await setUp();
  await drafts.markAsked("d1", Date.now() - KEY_MS - 1);
  const late = await click();
  assert(late.status === "unknown");
  assert.match(late.message, /tracker/);
  assert.equal(tasks.length, 0);
});

test("it stops asking when the request has ended", async () => {
  const { drafts } = await setUp(), envelope = new Envelope(30, () => {});
  let stopped = false;
  const tracker: Tracker = { list: async () => [], offers: async () => [], use: async () => "", create: (_person, _task, _key, signal) => new Promise((_, reject) => signal.addEventListener("abort", () => { stopped = true; reject(new Error("stopped")); })) };
  await assert.rejects(confirmDraft({ library: libraryOf(documents), drafts, tracker }, envelope, mia, "d1"));
  assert(stopped);
});

test("two drafts are two tasks, even if they look the same", async () => {
  const { tasks, click } = await setUp();
  await click("d1");
  assert.deepEqual(await click("d2"), { status: "created", task: "AT-2" });
  assert.equal(tasks.length, 2);
});

test("nobody can confirm a draft of another person, or one that isn't there", async () => {
  const { tasks, click } = await setUp();
  const other = await click("d1", omar);
  assert.equal(other.status, "not found");
  assert.deepEqual(other, await click("d99", mia));
  assert.equal(tasks.length, 0);
});

test("a draft whose document has changed isn't created", async () => {
  const { tasks, click } = await setUp();
  for (const now of [[], documents.map((one) => ({ ...one, text: "Something else." })), documents.map((one) => ({ ...one, team: "management" }))])
    assert.equal((await click("d1", mia, { library: libraryOf(now) })).status, "changed");
  assert.equal(tasks.length, 0);
});

test("a mistake of ours isn't hidden behind \"press again\"", async () => {
  await assert.rejects((await setUp({ lost: 1, error: new Error("tracker: http 401") })).click(), /401/);
});

test("without a connection to the tracker, the person hears how to get one", async () => {
  const { tasks, click } = await setUp({ lost: 1, error: new NotConnected("") }), answer = await click();
  assert(answer.status === "not connected");
  assert.match(answer.message, /\/tracker\/connect/);
  tasks.length = 0;
  assert.deepEqual(await click(), { status: "created", task: "AT-1" }, "and then the same draft works");
});

test("after \"not connected\", a person can still say no", async () => {
  const { click, drafts } = await setUp({ lost: 1, error: new NotConnected("") });
  await click();
  assert.equal(await drafts.refuse(mia, "d1"), true);
});

test("if an earlier try may have created the task, \"not connected\" doesn't change that", async () => {
  const { click, drafts } = await setUp({ lost: 1, error: new NotConnected("") });
  await drafts.markAsked("d1", Date.now() - 1000);
  assert.equal((await click()).status, "not connected");
  assert.equal(await drafts.refuse(mia, "d1"), false);
});

test("the model has no tool that confirms", () => {
  assert.deepEqual(workspace.definitions(mia).map((one) => one.name).filter((name) => /confirm|create/.test(name)), []);
});

test("a no that comes while we check the draft still counts", async () => {
  const { tasks, click, drafts } = await setUp(), library = { ...libraryOf(documents), find: async () => { await drafts.refuse(mia, "d1"); return documents[0]!; } };
  assert.equal((await click("d1", mia, { library })).status, "not found");
  assert.equal(tasks.length, 0);
});
