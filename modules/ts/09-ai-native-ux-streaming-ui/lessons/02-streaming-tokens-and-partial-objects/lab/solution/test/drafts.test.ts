import assert from "node:assert/strict";
import { after, test } from "node:test";
import { people } from "../src/data.ts";
import { openDatabase } from "../src/db/open.ts";
import { Drafts } from "../src/drafts.ts";

const { db, close } = await openDatabase(), mia = people[0]!, omar = people[1]!;
after(close);
const task = { id: "a", title: "Find out why 'lamps' arrive late", document: "D1", quote: "41 of 180 messages" };

test("what one copy saves, another copy finds", async () => {
  const one = new Drafts(db), two = new Drafts(db);
  await one.save(mia, [task, { ...task, id: "b" }]);
  assert.deepEqual(await two.find(mia, "a"), { ...task, asked: null, created: null });
  assert.deepEqual((await two.list(mia)).map((draft) => draft.id), ["a", "b"], "in the order in which they came");
  await two.markAsked("a", 100);
  await one.markAsked("a", Date.now());
  await one.markCreated("a", "AT-3");
  assert.deepEqual(await two.find(mia, "a"), { ...task, asked: 100, created: "AT-3" }, "the first time counts");
  assert.deepEqual(await two.find(mia, "b"), { ...task, id: "b", asked: null, created: null });
  await one.save(mia, []);
});

test("everybody finds only their own drafts", async () => {
  const drafts = new Drafts(db);
  await drafts.save(mia, [{ ...task, id: "c" }]);
  assert.equal(await drafts.find(omar, "c"), null);
  assert.deepEqual(await drafts.list(omar), []);
  assert.equal(await drafts.find(mia, "' OR 1=1 --"), null);
});
