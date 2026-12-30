import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, test } from "node:test";
import { Known } from "../src/errors.ts";
import { sql } from "drizzle-orm";
import { people } from "../src/data.ts";
import { openDatabase } from "../src/db/open.ts";
import { documents as table } from "../src/db/schema.ts";
import { savedEmbed, savedVectors, unpack } from "../src/embed.ts";
import { KEEP, libraryIn } from "../src/library.ts";
import { CANDIDATES, savedScore, type Score } from "../src/rerank.ts";
import { fillLibrary, seedDocuments } from "../src/seed.ts";
import { asInTexts, asWords } from "../src/words.ts";

const { db, close } = await openDatabase(), mia = people[0]!, omar = people[1]!;
await fillLibrary(db);
after(close);
const asFound: Score = async (_, found) => found.map(() => 0);
const library = libraryIn(db, savedEmbed(), asFound), byWords = libraryIn(db, async () => null, asFound), sorted = libraryIn(db, savedEmbed(), savedScore(), assert.fail);
const ids = async (found: Promise<{ id: string }[]>) => (await found).map((one) => one.id);
const ask = (number: string) => `I dropped my lamp, do you still have ${number}?`;

test("a part number is one word, however somebody writes it", () => {
  for (const written of ["SH-4471", "SH 4471", "SH4471", "SH\u20114471", "SH\u20134471", "SH - 4471"]) assert.equal(asWords(`Part ${written}.`), "Part SH4471.");
  assert.equal(asWords("sh 4471 and CB-1000, SW 2222"), "sh4471 and CB1000, SW2222");
  for (const text of ["It broke in 2026", "SH-44715", "WASH 4471", "my 2026 Arden", "SH-447", "up to 9 watts"]) assert.equal(asWords(text), text);
});

test("search by words finds a part in every spelling, alone and in a sentence", async () => {
  for (const written of ["SH-4471", "sh 4471", "SH4471", "SH\u20134471"]) for (const question of [written, ask(written)])
    assert((await ids(byWords.search(mia, question))).includes("SH-4471"), question);
  assert(!(await ids(byWords.search(mia, "4471"))).includes("SH-4417"));
});

test("it merges both searches by place", async () => {
  const vectors = savedVectors().questions;
  for (const question of [ask("SH4471"), "What do our customers say about delivery?", "it keeps going on and off"]) {
    const vector = JSON.stringify(unpack(vectors[asInTexts(question)]!)), points = new Map<string, number>();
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

test("a question without a word of the document finds it by its meaning", async () => {
  for (const [question, page] of [["it was smashed when I opened the box", "H16"], ["how long until it gets here", "H18"], ["I dropped it and there are splinters everywhere", "H14"]] as const) {
    assert(!(await ids(byWords.search(mia, question))).includes(page), question);
    assert((await ids(library.search(mia, question))).includes(page), question);
  }
});

test("everybody finds only the documents of their team, and enough of them", async () => {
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
  const down = libraryIn(db, async () => { throw new Error("the embedding service is down"); }, asFound);
  const never = libraryIn(db, () => new Promise(() => {}), asFound);
  for (const one of [down, never, byWords]) assert.equal((await ids(one.search(mia, "41 messages in November about late parcels")))[0], "D1");
  assert.deepEqual(await ids(down.search(mia, "zebra")), [], "no word fits, so nothing is found");
  assert.deepEqual(await ids(down.search(omar, "zebra")), [], "also when PostgreSQL reads the whole table");
});

test("a page that the search puts far down comes to the first place", async () => {
  const question = "how do I get rid of the one I have now", page = "H23";
  assert(!(await ids(library.search(mia, question))).includes(page));
  assert.equal((await ids(sorted.search(mia, question)))[0], page);
});

test("the model reads up to twenty texts of this person, and never one of another team", async () => {
  const seen: string[][] = [], spy = libraryIn(db, savedEmbed(), async (_, found) => (seen.push(found.map((one) => one.id)), found.map(() => 0)));
  assert.equal((await spy.search(mia, "What do late parcels cost us, and what are we doing about it?", 3)).length, 3);
  assert(seen[0]!.length > 10 && seen[0]!.length <= CANDIDATES && !seen[0]!.includes("D4"), seen[0]!.join());
  assert.deepEqual(await ids(spy.search(omar, "What do late parcels cost us, and what are we doing about it?")), ["D4"]);
});

test("when the model is down, the search goes on and the log says so", async () => {
  const problems: string[] = [], down = libraryIn(db, savedEmbed(), async () => { throw new Known("connection refused"); }, (problem) => problems.push(problem));
  assert.deepEqual(await ids(down.search(mia, "do you take Visa")), await ids(library.search(mia, "do you take Visa")));
  assert.match(problems.join(), /connection refused/);
});

test("every spelling gives the same result, with the part first", async () => {
  for (const number of ["SH-4471", "CB-7206", "SW-9339"]) {
    const [first, ...others] = await Promise.all([number, number.replace("-", " "), number.replace("-", "")].map((written) => ids(sorted.search(mia, ask(written)))));
    assert.equal(first![0], number);
    for (const other of others) assert.deepEqual(other, first);
  }
});

test("the models see the spelling of the documents", async () => {
  const seen: string[] = [], spy = libraryIn(db, async (question) => (seen.push(question), null), async (question, found) => (seen.push(question), found.map(() => 0)));
  await spy.search(mia, ask("sh4471"));
  assert.deepEqual(seen, [ask("SH-4471"), ask("SH-4471")]);
});

test("it finds what the saved replies were made from", async () => {
  const { replies } = JSON.parse(readFileSync(new URL("../replies/briefs.json", import.meta.url), "utf8")) as { replies: { question: string; documents: string[] }[] };
  assert.equal(replies.length, 8);
  for (const { question, documents } of replies) {
    assert(savedVectors().questions[question], `no saved vector: ${question}`);
    assert.deepEqual(await ids(sorted.search(mia, question)), documents, question);
  }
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
