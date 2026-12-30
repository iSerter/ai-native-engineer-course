import assert from "node:assert/strict";
import { test } from "node:test";
import { confirmDraft } from "../src/confirm.ts";
import { documents, people } from "../src/data.ts";
import { Drafts } from "../src/drafts.ts";
import { Envelope, type RequestRecord } from "../src/envelope.ts";
import { KEY_MS, NoAnswer, type Tracker } from "../src/tracker.ts";
import { workspace } from "../src/tools/workspace.ts";

const mia = people.find((one) => one.id === "mia")!, omar = people.find((one) => one.id === "omar")!;
const draft = { id: "d1", title: "Find out why lamps arrive late", document: "D1", quote: "41 of 180 messages" };

/** A tracker that creates one task for each key. `lost` answers never arrive. */
function setUp({ lost = 0, error = new NoAnswer("") as Error } = {}) {
  const drafts = new Drafts(), tasks: { key: string; team: string; title: string }[] = [];
  drafts.save(mia, [draft, { ...draft, id: "d2" }]);
  const tracker: Tracker = {
    list: async () => [],
    create: async ({ team, title }, key) => {
      await new Promise((next) => setTimeout(next, 5));
      if (!tasks.some((one) => one.key === key)) tasks.push({ key, team, title });
      if (lost-- > 0) throw error;
      return `AT-${tasks.findIndex((one) => one.key === key) + 1}`;
    },
  };
  const records: RequestRecord[] = [], deps = { documents, drafts, tracker };
  const click = async (id = "d1", person = mia, changes = {}) => {
    const envelope = new Envelope(1000, (record) => records.push(record));
    try { return await confirmDraft({ ...deps, ...changes }, envelope, person, id); } finally { envelope.end("test"); }
  };
  return { tasks, records, click, drafts };
}

test("TODO 3: a click creates the task, and a second click finds the same one", async () => {
  const { tasks, click, records } = setUp();
  assert.deepEqual(await click(), { status: "created", task: "AT-1" });
  assert.deepEqual([tasks[0]!.team, tasks[0]!.title], ["support", draft.title]);
  assert.equal(records[0]!.stage, "action");
  tasks.length = 0; // the tracker has forgotten the key
  assert.deepEqual(await click(), { status: "created", task: "AT-1" });
  assert.equal(tasks.length, 0, "our own record comes first");
});

test("TODO 3: two clicks at the same moment create one task", async () => {
  const { tasks, click } = setUp();
  assert.deepEqual(await Promise.all([click(), click()]), [{ status: "created", task: "AT-1" }, { status: "created", task: "AT-1" }]);
  assert.equal(tasks.length, 1);
});

test("TODO 3: if we don't know what happened, we say so, and the next click is safe", async () => {
  const { tasks, click } = setUp({ lost: 1 }), first = await click();
  assert(first.status === "unknown");
  assert.match(first.message, /don't know/);
  assert.match(first.message, /again/);
  assert.deepEqual(await click(), { status: "created", task: "AT-1" });
  assert.equal(tasks.length, 1);
});

test("TODO 3: once we have asked, the task may exist, so a changed document doesn't matter any more", async () => {
  const { tasks, click } = setUp({ lost: 1 });
  assert.equal((await click()).status, "unknown");
  assert.deepEqual(await click("d1", mia, { documents: [] }), { status: "created", task: "AT-1" });
  assert.equal(tasks.length, 1);
});

test("TODO 3: when the tracker may have forgotten the key, a person has to look", async () => {
  const { tasks, click, drafts } = setUp({ lost: 1 });
  await click();
  drafts.find(mia, "d1")!.asked! -= KEY_MS + 1;
  tasks.length = 0;
  const late = await click();
  assert(late.status === "unknown");
  assert.match(late.message, /tracker/);
  assert.equal(tasks.length, 0);
});

test("TODO 3: it stops asking when the request has ended", async () => {
  const { drafts } = setUp(), envelope = new Envelope(30, () => {});
  let stopped = false;
  const tracker: Tracker = { list: async () => [], create: (_task, _key, signal) => new Promise((_, reject) => signal.addEventListener("abort", () => { stopped = true; reject(new Error("stopped")); })) };
  await assert.rejects(confirmDraft({ documents, drafts, tracker }, envelope, mia, "d1"));
  assert(stopped);
});

test("TODO 3: two drafts are two tasks, even if they look the same", async () => {
  const { tasks, click } = setUp();
  await click("d1");
  assert.deepEqual(await click("d2"), { status: "created", task: "AT-2" });
  assert.equal(tasks.length, 2);
});

test("TODO 3: nobody can confirm a draft of another person, or one that isn't there", async () => {
  const { tasks, click } = setUp();
  const other = await click("d1", omar);
  assert.equal(other.status, "not found");
  assert.deepEqual(other, await click("d99", mia));
  assert.equal(tasks.length, 0);
});

test("TODO 3: a draft whose document has changed isn't created", async () => {
  const { tasks, click } = setUp();
  for (const now of [[], documents.map((one) => ({ ...one, text: "Something else." })), documents.map((one) => ({ ...one, team: "management" }))])
    assert.equal((await click("d1", mia, { documents: now })).status, "changed");
  assert.equal(tasks.length, 0);
});

test("TODO 3: a mistake of ours isn't hidden behind \"press again\"", async () => {
  await assert.rejects(setUp({ lost: 1, error: new Error("tracker: http 401") }).click(), /401/);
});

test("the model has no tool that confirms", () => {
  assert.deepEqual(workspace.definitions().map((one) => one.name).filter((name) => /confirm|create/.test(name)), []);
});
