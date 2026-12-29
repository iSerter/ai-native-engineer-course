#!/usr/bin/env node
/**
 * How often does search by meaning find the right part?
 * Run: node data/search.mjs (nothing to install, no model needed)
 *
 * vectors.json holds the vectors of every text and question. We made them once, with embed.mjs.
 */
import { readFileSync } from "node:fs";
import { list, parts } from "./catalogue.mjs";
import { pages } from "./help.mjs";

const SIZE = 384;
const saved = JSON.parse(readFileSync(new URL("vectors.json", import.meta.url), "utf8"));
export const unpack = (text) => {
  const numbers = new Int8Array(Buffer.from(text, "base64"));
  return Array.from({ length: numbers.length / SIZE }, (_, i) => numbers.subarray(i * SIZE, (i + 1) * SIZE));
};
export const vectors = Object.fromEntries(Object.entries(saved).map(([name, text]) => [name, unpack(text)]));

/** 1 means the same direction, 0 means nothing in common. */
export function similarity(a, b) {
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < SIZE; i++) (ab += a[i] * b[i]), (aa += a[i] * a[i]), (bb += b[i] * b[i]);
  return ab / Math.sqrt(aa * bb);
}

/** Every text, best match first. */
export const by_meaning = (question, texts) =>
  texts.map((vector, i) => ({ i, score: similarity(question, vector) })).sort((a, b) => b.score - a.score);
const place = (question, texts, wanted) => by_meaning(question, texts).findIndex(({ i }) => i === wanted) + 1;

/** Cuts a text every `size` characters. With `overlap`, each piece repeats the end of the last one. */
export function cut(text, size, overlap = 0) {
  const pieces = [];
  for (let start = 0; start < text.length; start += size - overlap) pieces.push(text.slice(start, start + size));
  return pieces;
}

/** Was this file started directly, or imported by another lesson? */
if (process.argv[1] === import.meta.filename) {
  const five = (places) => `${places.filter((p) => p <= 5).length} of ${places.length}`;
  const texts = [...parts, ...pages].map(({ text }) => text);

  console.log("Do you have SH-4471?");
  for (const { i, score } of by_meaning(vectors.numbers[1], vectors.texts).slice(0, 5)) console.log(`  ${score.toFixed(3)}  ${texts[i]}`);
  console.log(`  ...\n  place ${place(vectors.numbers[1], vectors.texts, 1)}: ${texts[1]}`);
  const [best] = by_meaning(vectors.numbers[0], vectors.texts);
  console.log(`Do you have SH-4417?\n  ${best.score.toFixed(3)}  ${texts[best.i]}`);

  console.log("\nThe parts list, cut every 500 characters");
  const pieces = cut(list, 500);
  console.log(pieces[1].split("\n").slice(-3).map((row) => `  | ${row}`).join("\n"));
  console.log("  ---- cut ----");
  console.log(pieces[2].split("\n").slice(0, 3).map((row) => `  | ${row}`).join("\n"));
  const is_whole = (all) => ({ heading, row }) =>
    all.some((piece) => piece.includes(`${row}\n`) && piece.lastIndexOf(heading, piece.indexOf(row)) >= 0);
  for (const overlap of [0, 100]) {
    const all = cut(list, 500, overlap);
    console.log(`  overlap ${overlap}: ${all.length} pieces, ${parts.filter((p) => !is_whole(all)(p)).length} parts lose their heading or part of their line`);
  }

  console.log("\nIs the right text in the best five?");
  const home = parts.map(({ number }) => pieces.findIndex((piece) => piece.includes(number)));
  const in_pieces = vectors.numbers.map((q, i) => (home[i] < 0 ? Infinity : place(q, vectors.pieces, home[i])));
  console.log(`  cut every 500 characters: ${five(in_pieces)}`);
  console.log(`    only the parts that the cut left whole: ${five(in_pieces.filter((_, i) => is_whole(pieces)(parts[i])))}`);
  console.log(`  one text per part: ${five(vectors.numbers.map((q, i) => place(q, vectors.texts, i)))}`);

  console.log("\nThe same search in a smaller shop, always with all the help pages");
  for (const size of [10, 50, 100, 200, 400]) {
    const shop = [...vectors.texts.slice(0, size), ...vectors.texts.slice(parts.length)];
    const by_number = vectors.numbers.slice(0, size).map((q, i) => place(q, shop, i));
    const by_words = vectors.words.map((q, i) => place(q, shop, size + i));
    console.log(`  ${String(size).padStart(3)} parts: part numbers ${five(by_number)} (${Math.round((100 * by_number.filter((p) => p <= 5).length) / size)}%), customer's words ${five(by_words)}`);
  }

  console.log("\nLooking it up in a table");
  const table = new Map(parts.map((part) => [part.number, part]));
  console.log(`  by its exact number: ${parts.filter((part) => table.get(part.number) === part).length} of ${parts.length}`);
  for (const typed of ["SH-4471", "sh 4471", "Do you have SH-4471?"]) console.log(`  "${typed}": ${table.has(typed) ? "found" : "nothing"}`);
}
