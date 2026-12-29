#!/usr/bin/env node
/**
 * Two searches, one list of results: search by meaning, search by words (BM25), and both together.
 * Run: node data/hybrid.mjs (nothing to install, no model needed)
 *
 * The shop's texts and the search by meaning come from the last lesson.
 */
import { readFileSync } from "node:fs";
import { parts } from "../../01-why-naive-rag-fails/data/catalogue.mjs";
import { pages } from "../../01-why-naive-rag-fails/data/help.mjs";
import { by_meaning, unpack, vectors } from "../../01-why-naive-rag-fails/data/search.mjs";

export const texts = [...parts, ...pages].map(({ text }) => text);
export const sentence = (number) => `I dropped my lamp, do you still have ${number}?`;

/** "SH-4471" stays one word. */
const words = (text) => text.toLowerCase().match(/[a-z0-9]+(-[a-z0-9]+)*/g) ?? [];

// ---- BM25, with the usual settings k1 = 1.2 and b = 0.75
const docs = texts.map(words);
const average = docs.reduce((sum, doc) => sum + doc.length, 0) / docs.length;
const found_in = new Map();
for (const doc of docs) for (const word of new Set(doc)) found_in.set(word, (found_in.get(word) ?? 0) + 1);

/** A rare word counts for more than a common one. */
export const weight = (word) => {
  const n = found_in.get(word) ?? 0;
  return Math.log(1 + (docs.length - n + 0.5) / (n + 0.5));
};
/** With `skip_common`, words that more than half of the texts contain don't count, such as "lamp". */
export function by_words(question, { skip_common = false } = {}) {
  const asked = [...new Set(words(question))].filter((word) => !skip_common || (found_in.get(word) ?? 0) <= docs.length / 2);
  const score = (doc) => {
    let sum = 0;
    for (const word of asked) {
      const times = doc.filter((w) => w === word).length;
      sum += (weight(word) * times * 2.2) / (times + 1.2 * (0.25 + (0.75 * doc.length) / average));
    }
    return sum;
  };
  return docs.map((doc, i) => ({ i, score: score(doc) })).filter(({ score }) => score > 0).sort((a, b) => b.score - a.score);
}

/** Reciprocal Rank Fusion: only the places count, not the scores. `keep` is how much of each list we use. */
export function fuse(lists, keep = 10, k = 60) {
  const total = new Map();
  for (const list of lists)
    list.slice(0, keep).forEach(({ i }, at) => total.set(i, (total.get(i) ?? 0) + 1 / (k + at + 1)));
  return [...total].map(([i, score]) => ({ i, score })).sort((a, b) => b.score - a.score);
}

export const place = (results, wanted) => results.findIndex(({ i }) => i === wanted) + 1 || Infinity;
export const in_sentences = unpack(JSON.parse(readFileSync(new URL("vectors.json", import.meta.url), "utf8")).in_sentences);

/** Every question with its two lists. `wanted` is the text that answers it. */
export const questions = [
  ...parts.map(({ number }, i) => ({ kind: "number", ask: sentence(number), vector: in_sentences[i], wanted: i })),
  ...pages.map(({ ask }, i) => ({ kind: "words", ask, vector: vectors.words[i], wanted: parts.length + i })),
].map((q) => ({ ...q, meaning: by_meaning(q.vector, vectors.texts), words: by_words(q.ask), rare: by_words(q.ask, { skip_common: true }) }));

/** Many texts get exactly the same score by words. This puts each group of them in a random order. */
let seed = 7;
const random = () => (seed = (seed * 48271) % 2147483647);
const shuffle_ties = (list) => list.map((item) => ({ ...item, key: random() })).sort((a, b) => b.score - a.score || a.key - b.key);

if (process.argv[1] === import.meta.filename) {
  const { ask, wanted, meaning, words: exact } = questions[1];
  console.log(ask);
  for (const [name, results] of [["meaning", meaning], ["words", exact], ["both, ten of each", fuse([meaning, exact])]]) {
    console.log(`  by ${name}: the right part is in place ${place(results, wanted)}`);
    for (const { i, score } of results.slice(0, 5))
      console.log(`    ${score.toFixed(4).padStart(7)}  ${texts[i].slice(0, 50).padEnd(50)}  by meaning ${place(meaning, i)}, by words ${place(exact, i)}`);
  }

  /** Counts 20 times, with the ties in another order each time, and gives the lowest and the highest. */
  const count = (kind, results) => {
    const asked = questions.filter((q) => q.kind === kind);
    const runs = Array.from({ length: 20 }, () => asked.filter((q) => place(results(q), q.wanted) <= 5).length);
    const [low, high] = [Math.min(...runs), Math.max(...runs)];
    return `${low === high ? low : `${low} to ${high}`} of ${asked.length}`;
  };
  console.log("\nIs the right text in the best five?      number in a sentence   customer's words");
  const row = (label, results) => console.log(`  ${label.padEnd(38)} ${count("number", results).padEnd(22)} ${count("words", results)}`);
  row("by meaning", (q) => q.meaning);
  row("by words", (q) => shuffle_ties(q.words));
  for (const keep of [50, 20, 10, 5]) row(`both, ${keep} of each`, (q) => fuse([q.meaning, shuffle_ties(q.words)], keep));
  console.log('  without words that more than half of the texts have, such as "lamp":');
  row("by words", (q) => shuffle_ties(q.rare));
  for (const keep of [50, 10]) row(`both, ${keep} of each`, (q) => fuse([q.meaning, shuffle_ties(q.rare)], keep));
  console.log(`  "lamp" is in ${found_in.get("lamp")} of ${docs.length} texts`);

  console.log("\nA number that is lost when we merge 50 of each");
  const lost = questions.find((q) => q.kind === "number" && place(fuse([q.meaning, q.words], 50), q.wanted) > 5);
  const merged = fuse([lost.meaning, lost.words], 50);
  console.log(`  ${lost.ask}`);
  for (const { i, score } of [merged[0], merged.find(({ i }) => i === lost.wanted)])
    console.log(`    ${score.toFixed(4)}  ${texts[i].slice(0, 50).padEnd(50)}  by meaning ${place(lost.meaning, i)}, by words ${place(lost.words, i)}, both ${place(merged, i)}`);
  const { score } = lost.words.find(({ i }) => i === merged[0].i);
  console.log(`  ${lost.words.filter((item) => item.score === score).length} texts have exactly the same score by words as the first one`);
}
