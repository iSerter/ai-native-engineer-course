#!/usr/bin/env node
/**
 * Makes scores.json. You only need this if you change a text or a question.
 * Run: npm install @huggingface/transformers, then node score.mjs. It takes about a minute on a laptop.
 *
 * The second model is ms-marco-MiniLM-L6-v2, a 23 MB download in this form. It reads the question and
 * one text together, and gives them one score.
 */
import { writeFileSync } from "node:fs";
import { AutoModelForSequenceClassification, AutoTokenizer, pipeline } from "@huggingface/transformers";
import { by_meaning, vectors } from "../../01-why-naive-rag-fails/data/search.mjs";
import { by_words, fuse, questions, texts } from "../../02-hybrid-retrieval-bm25-and-vectors/data/hybrid.mjs";
import { asks, fits } from "./rerank.mjs";

const small = { dtype: "q8" };
const embed = await pipeline("feature-extraction", "Xenova/bge-small-en-v1.5", small);
const prefix = "Represent this sentence for searching relevant passages: ";
const rows = (await embed(asks.map(({ ask }) => prefix + ask), { pooling: "cls", normalize: true })).tolist();
const ask_vectors = rows.map((row) => Int8Array.from(row, (x) => Math.round(x * 2 * 127)));

const name = "Xenova/ms-marco-MiniLM-L-6-v2";
const tokenizer = await AutoTokenizer.from_pretrained(name);
const model = await AutoModelForSequenceClassification.from_pretrained(name, small);

const scores = {};
async function score(ask, results) {
  const known = (scores[ask] ??= {});
  const list = results.map(({ i }) => i).filter((i) => !(i in known));
  if (!list.length) return;
  const pairs = tokenizer(list.map(() => ask), { text_pair: list.map((i) => texts[i]), padding: true, truncation: true });
  const { logits } = await model(pairs);
  logits.tolist().forEach(([value], at) => (known[list[at]] = Number(value.toFixed(3))));
}

for (const q of questions) await score(q.ask, fuse([q.meaning, q.words]));
for (const [n, { lamp, ask }] of asks.entries()) {
  const lists = [by_meaning(ask_vectors[n], vectors.texts), by_words(ask)];
  await score(ask, fuse(lists));
  for (const year of [2023, 2024, 2025, 2026]) await score(ask, fuse(lists.map((list) => list.filter(fits(lamp, year)))));
}
const bytes = Buffer.concat(ask_vectors.map((v) => Buffer.from(v.buffer)));
writeFileSync(new URL("scores.json", import.meta.url), JSON.stringify({ asks: bytes.toString("base64"), scores }));

// How long does it take? The middle one of several runs.
for (const size of [20, texts.length]) {
  const times = [];
  for (let run = 0; run < (size === 20 ? 15 : 3); run++) {
    const start = performance.now();
    for (let i = 0; i < size; i += 40) {
      const batch = texts.slice(i, Math.min(i + 40, size));
      await model(tokenizer(batch.map(() => asks[0].ask), { text_pair: batch, padding: true, truncation: true }));
    }
    times.push(performance.now() - start);
  }
  console.log(`${size} texts: ${Math.round(times.sort((a, b) => a - b)[times.length >> 1])} ms`);
}
