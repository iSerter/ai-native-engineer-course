import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, test } from "node:test";
import { sql } from "drizzle-orm";
import { people } from "../src/data.ts";
import { openDatabase } from "../src/db/open.ts";
import { documents as table } from "../src/db/schema.ts";
import { savedEmbed, savedVectors, unpack } from "../src/embed.ts";
import { KEEP, libraryIn } from "../src/library.ts";
import { fillLibrary, seedDocuments } from "../src/seed.ts";
import { asWords } from "../src/words.ts";

const { db, close } = await openDatabase(), mia = people[0]!, omar = people[1]!;
await fillLibrary(db);
after(close);
const library = libraryIn(db, savedEmbed()), byWords = libraryIn(db, async () => null);
const ids = async (found: Promise<{ id: string }[]>) => (await found).map((one) => one.id);
const ask = (number: string) => `I dropped my lamp, do you still have ${number}?`;

test("TODO 1: a part number is one word, however somebody writes it", () => {
  for (const written of ["SH-4471", "SH 4471", "SH4471", "SH\u20114471", "SH\u20134471", "SH - 4471"]) assert.equal(asWords(`Part ${written}.`), "Part SH4471.");
  assert.equal(asWords("sh 4471 and CB-1000, SW 2222"), "sh4471 and CB1000, SW2222");
  for (const text of ["It broke in 2026", "SH-44715", "WASH 4471", "my 2026 Arden", "SH-447", "up to 9 watts"]) assert.equal(asWords(text), text);
});

test("TODO 1: search by words finds a part in every spelling, alone and in a sentence", async () => {
  for (const written of ["SH-4471", "sh 4471", "SH4471", "SH\u20134471"]) for (const question of [written, ask(written)])
    assert((await ids(byWords.search(mia, question))).includes("SH-4471"), question);
  assert(!(await ids(byWords.search(mia, "4471"))).includes("SH-4417"));
});

test("TODO 3: it merges both searches by place", async () => {
  const vectors = savedVectors().questions;
  for (const question of [ask("SH4471"), "What do our customers say about delivery?", "it keeps going on and off"]) {
    const vector = JSON.stringify(unpack(vectors[question]!)), points = new Map<string, number>();
    const lists = [
      await db.execute<{ id: string }>(sql`SELECT id, embedding <=> ${vector}::vector AS score FROM documents WHERE team = 'support' ORDER BY score, id LIMIT 10`),
      await db.execute<{ id: string }>(sql`SELECT id FROM (SELECT id, words <@> to_bm25query(${asWords(question)}, 'documents_words') AS score FROM documents WHERE team = 'support' ORDER BY score LIMIT 10) AS found ORDER BY score, id`),
    ];
    for (const { rows } of lists) rows.forEach(({ id }, at) => points.set(id, (points.get(id) ?? 0) + 1 / (61 + at)));
    const best = [...points].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([id]) => id);
    assert.equal(KEEP, 10);
    assert.deepEqual(await ids(library.search(mia, question, 8)), best.slice(0, 8), question);
  }
});

test("TODO 3: a question without a word of the document finds it by its meaning", async () => {
  for (const [question, page] of [["it was smashed when I opened the box", "H16"], ["how long until it gets here", "H18"], ["I dropped it and there are splinters everywhere", "H14"]] as const) {
    assert(!(await ids(byWords.search(mia, question))).includes(page), question);
    assert((await ids(library.search(mia, question))).includes(page), question);
  }
});

test("TODO 2: everybody finds only the documents of their team, and enough of them", async () => {
  const question = "What do late parcels cost us, and what are we doing about it?";
  assert.deepEqual(await ids(library.search(omar, question)), ["D4"]);
  assert(!(await ids(library.search(mia, question, 50))).includes("D4"));
  assert.equal(await library.find(mia, "D4"), null);
  assert.equal((await library.find(omar, "D4"))!.title, "Carrier contract, draft");
  // The managers write a lot about late parcels. That must not push Mia's documents out of the lists.
  const vector = unpack(savedVectors().documents.D1!), many = Array.from({ length: 200 }, (_, n) => ({ id: `M${n}`, team: "management", title: "Late parcels", text: "Late parcels cost us", words: "late parcels cost us", embedding: vector }));
  await db.insert(table).values(many);
  try {
    // BM25 counts words over all teams, so "late parcels" is worth less now. The other words still find D1.
    for (const found of [await ids(library.search(mia, question)), await ids(byWords.search(mia, "41 messages in November about late parcels"))]) {
      assert.equal(found.length, 5);
      assert(found.includes("D1") && !found.some((id) => id.startsWith("M")), found.join());
    }
  } finally {
    await db.delete(table).where(sql`id LIKE 'M%'`);
    await db.execute(sql`VACUUM documents`); // until then, BM25 counts the deleted rows too
  }
});

test("without a vector, the search by words goes on alone", async () => {
  const down = libraryIn(db, async () => { throw new Error("the embedding service is down"); });
  const never = libraryIn(db, () => new Promise(() => {}));
  for (const one of [down, never, byWords]) assert.equal((await ids(one.search(mia, "41 messages in November about late parcels")))[0], "D1");
  assert.deepEqual(await ids(down.search(mia, "zebra")), [], "no word fits, so nothing is found");
  assert.deepEqual(await ids(down.search(omar, "zebra")), [], "also when PostgreSQL reads the whole table");
});

test("TODO 3: it finds what the saved replies were made from", async () => {
  const { replies } = JSON.parse(readFileSync(new URL("../replies/briefs.json", import.meta.url), "utf8")) as { replies: { question: string; documents: string[] }[] };
  assert.equal(replies.length, 4);
  for (const { question, documents } of replies) assert.deepEqual(await ids(library.search(mia, question, 10)), documents, question);
});

test("a question is never part of the SQL", async () => {
  for (const question of ["'); DROP TABLE documents; --", "\\", "' OR 1=1 --", "???", "x".repeat(300)]) await library.search(mia, question);
  assert.equal((await db.select().from(table)).length, 427);
});

test("filling the library again changes nothing", async () => {
  const versions = async () => (await db.execute(sql`SELECT id, xmin::text FROM documents ORDER BY id`)).rows, before = await versions();
  await fillLibrary(db);
  assert.equal(before.length, 427);
  assert.deepEqual(await versions(), before, "it didn't write a single row");
  const [d1] = seedDocuments(), next = { ...d1!, text: "The new text." };
  await fillLibrary(db, [next]);
  assert.equal((await library.find(mia, "D1"))!.text, "The new text.");
  await fillLibrary(db, [d1!]);
});
