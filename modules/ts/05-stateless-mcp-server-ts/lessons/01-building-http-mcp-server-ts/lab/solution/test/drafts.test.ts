import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { people } from "../src/data.ts";
import { Drafts } from "../src/drafts.ts";

const folder = mkdtempSync(join(tmpdir(), "atlas-")), mia = people[0]!, omar = people[1]!;
after(() => rmSync(folder, { recursive: true, force: true }));
const task = { id: "a", title: "Find out why 'lamps' arrive late", document: "D1", quote: "41 of 180 messages" };

test("TODO 3: what one copy saves, another copy finds", () => {
  const file = join(folder, "one.db"), one = new Drafts(file), two = new Drafts(file);
  one.save(mia, [task, { ...task, id: "b" }]);
  assert.deepEqual({ ...two.find(mia, "a") }, { ...task, asked: null, created: null });
  assert.deepEqual(two.list(mia).map((draft) => draft.id), ["a", "b"], "in the order in which they came");
  two.markAsked("a", 100);
  one.markAsked("a", 200);
  one.markCreated("a", "AT-3");
  assert.deepEqual([two.find(mia, "a")!.asked, two.find(mia, "a")!.created], [100, "AT-3"], "the first time counts");
  assert.deepEqual([two.find(mia, "b")!.asked, two.find(mia, "b")!.created], [null, null]);
  assert.deepEqual({ ...new Drafts(file).find(mia, "a") }, { ...task, asked: 100, created: "AT-3" }, "also after a restart");
});

test("everybody finds only their own drafts", () => {
  const drafts = new Drafts();
  drafts.save(mia, [task]);
  assert.equal(drafts.find(omar, "a"), null);
  assert.deepEqual(drafts.list(omar), []);
  assert.equal(drafts.find(mia, "' OR 1=1 --"), null);
});
