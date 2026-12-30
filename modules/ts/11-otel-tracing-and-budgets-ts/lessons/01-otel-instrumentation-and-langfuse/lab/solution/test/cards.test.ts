import assert from "node:assert/strict";
import { test } from "node:test";
import { readCards, type Card } from "../src/cards.ts";
import { diff } from "../src/diff.ts";

const task: Card = { kind: "task", id: "t1", title: "Check the listings", document: "D3", quote: "7 were too tall", state: "open", task: null };
const mail: Card = { kind: "mail", id: "m1", to: "Omar", subject: "November", state: "open", question: "q1", text: "22 lamps came back [D3].", was: null, doubts: [] };

test("TODO 1: cards that the page knows arrive as they are", () => {
  assert.deepEqual(readCards([task, mail]), [task, mail]);
});
test("TODO 1: a card that the page doesn't know has no content, and doesn't hide the others", () => {
  const strange = [{ ...task, kind: "refund" }, { ...task, state: "half done" }, { ...task, title: undefined }, { ...mail, question: 7 }, null, "card"];
  const cards = readCards([task, ...strange, mail]);
  assert.deepEqual(cards.map((one) => one.kind), ["task", ...strange.map(() => "unknown"), "mail"]);
  assert.equal(new Set(cards.map((one) => one.id)).size, cards.length);
  assert.doesNotMatch(JSON.stringify(cards.slice(1, -1)), /listings|q1/);
});
test("TODO 1: a card with a field that the page can't show is unknown too", () => {
  assert.equal(readCards([{ ...mail, copyTo: "everyone@shop.example" }])[0]!.kind, "unknown");
});

const pieces = (before: string, after: string) => diff(before, after).map(({ kind, text }) => `${kind}: ${text.trim()}`);
test("TODO 2: the pieces show what has changed", () => {
  assert.deepEqual(pieces("Late parcels: about 22% of messages.", "Late parcels: 41 of 180 messages."), ["same: Late parcels:", "old: about 22%", "new: 41", "same: of", "new: 180", "same: messages."]);
  assert.deepEqual(pieces("a b c", "a c"), ["same: a", "old: b", "same: c"]);
  assert.deepEqual(pieces("a c", "a b c d"), ["same: a", "new: b", "same: c", "new: d"]);
});
test("TODO 2: the same text is one piece, and no words in common are two", () => {
  assert.deepEqual([pieces("a b", "a b"), pieces("a b", "c d"), pieces("", "a"), pieces("a", ""), pieces("", "")], [["same: a b"], ["old: a b", "new: c d"], ["new: a"], ["old: a"], []]);
});
test("TODO 2: as many words as possible stay", () => {
  assert.deepEqual(pieces("1 2 3 4 5", "9 5 1 2 3 4"), ["new: 9 5", "same: 1 2 3 4", "old: 5"]);
});
test("TODO 2: a word that moves is old in one place and new in the other", () => {
  assert.deepEqual(pieces("very late parcels", "late parcels very"), ["old: very", "same: late parcels", "new: very"]);
});
test("TODO 2: together, the pieces are exactly the text that goes out", () => {
  const words = ["late", "lamps", "[D1].", "41", "of", "\n\n", " ", "and"], pick = (seed: number) => Array.from({ length: seed % 9 }, (_, at) => words[(seed * (at + 3) * 7 + at) % words.length]).join(" ");
  for (let seed = 1; seed < 400; seed++) {
    const before = pick(seed), after = pick(seed * 5 + 1), all = diff(before, after);
    assert.equal(all.filter((one) => one.kind !== "old").map((one) => one.text).join(""), after);
    assert.equal(all.filter((one) => one.kind !== "new").map((one) => one.text).join("").replace(/\s+/g, ""), before.replace(/\s+/g, ""), "and without the new ones, the words of the old text");
    assert(all.every((one, at) => one.kind !== all[at + 1]?.kind), "neighbours of one kind are one piece");
  }
});
