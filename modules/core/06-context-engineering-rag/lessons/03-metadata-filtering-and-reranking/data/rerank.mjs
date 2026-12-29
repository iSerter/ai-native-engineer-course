#!/usr/bin/env node
/**
 * Filter by what the shop already knows, then let a slower model sort the few texts that are left.
 * Run: node data/rerank.mjs (nothing to install, no model needed)
 *
 * scores.json holds the second model's scores. We made them once, with score.mjs. The texts and the
 * two searches come from the last two lessons.
 */
import { readFileSync } from "node:fs";
import { parts } from "../../01-why-naive-rag-fails/data/catalogue.mjs";
import { pages } from "../../01-why-naive-rag-fails/data/help.mjs";
import { by_meaning, unpack, vectors } from "../../01-why-naive-rag-fails/data/search.mjs";
import { by_words, fuse, place, questions, texts } from "../../02-hybrid-retrieval-bm25-and-vectors/data/hybrid.mjs";

/** What we know about each text. Most help pages are about every lamp, so they have no lamp or year. */
export const about = [...parts, ...pages];
const lamps = [...new Set(parts.map(({ lamp }) => lamp))].sort();
const kinds = [...new Set(parts.map(({ kind }) => kind))];
/** One question for each lamp and kind of part. It doesn't say which year. */
export const asks = lamps.flatMap((lamp) =>
  kinds.map((kind) => ({ lamp, kind, ask: `My ${lamp} is broken. Which ${kind.toLowerCase()} do I need?` }))
);

/** Keeps texts about the customer's own lamp, and texts about every lamp. */
export const fits = (lamp, year) => ({ i }) => !about[i].lamp || (about[i].lamp === lamp && about[i].year === year);

/**
 * The filter for one question. What the customer writes beats what the order says: if the question names
 * a part, another lamp or another year, we search everything.
 */
export function filter_for(question, order) {
  const everything = () => true;
  if (/\b(SH|BS|SW|CB|RG)[- ]?\d{4}\b/i.test(question)) return everything;
  if (lamps.some((lamp) => lamp !== order.lamp && new RegExp(`\\b${lamp}\\b`, "i").test(question))) return everything;
  if ((question.match(/\b20\d\d\b/g) ?? []).some((year) => Number(year) !== order.year)) return everything;
  return fits(order.lamp, order.year);
}

if (process.argv[1] === import.meta.filename) {
  const saved = JSON.parse(readFileSync(new URL("scores.json", import.meta.url), "utf8"));
  const ask_vectors = unpack(saved.asks);
  const rerank = (ask, results) =>
    results.map(({ i }) => ({ i, score: saved.scores[ask][i] })).sort((a, b) => b.score - a.score);
  const show = (results) => results.slice(0, 5).forEach(({ i }, at) => console.log(`    ${at + 1}  ${texts[i].slice(0, 66)}`));

  // Every lamp, year and kind of part that the shop has: the question, and what the customer's order says.
  const cases = asks.flatMap((a, n) =>
    [2023, 2024, 2025, 2026]
      .filter((year) => parts.some((p) => p.lamp === a.lamp && p.kind === a.kind && p.year === year))
      .map((year) => {
        const lists = [by_meaning(ask_vectors[n], vectors.texts), by_words(a.ask)];
        const fit = fits(a.lamp, year);
        const plain = fuse(lists), filtered = fuse(lists.map((list) => list.filter(fit)));
        const right = ({ i }) => about[i].kind === a.kind && about[i].lamp === a.lamp && about[i].year === year;
        return { ...a, year, right, fit, plain, late: plain.filter(fit), filtered, sorted: rerank(a.ask, filtered) };
      })
  );
  const example = cases.find((c) => c.lamp === "Arden" && c.kind === "Shade" && c.year === 2026);
  console.log(`${example.ask} (The order says 2026.)`);
  for (const step of ["plain", "filtered", "sorted"]) console.log(`  ${step}`), show(example[step]);

  const different = new Set(cases.map((c) => c.ask)).size;
  console.log(`\n${cases.length} lamps, years and kinds of part, ${different} different questions`);
  for (const step of ["plain", "late", "filtered", "sorted"]) {
    const fives = cases.map((c) => ({ c, five: c[step].slice(0, 5) }));
    const shown = fives.flatMap(({ c, five }) => five.filter(({ i }) => i < parts.length).map((r) => ({ c, r })));
    console.log(
      `  ${step.padEnd(9)} right part in the best five: ${fives.filter(({ c, five }) => five.some(c.right)).length};  parts shown: ${shown.length}, ` +
        `right lamp: ${shown.filter(({ c, r }) => about[r.i].lamp === c.lamp).length}, right year too: ${shown.filter(({ c, r }) => c.fit(r)).length}`
    );
  }

  console.log("\nThe questions of the last lesson, from a customer whose order says Arden, 2026");
  const order = { lamp: "Arden", year: 2026 };
  const in_five = (asked, filter) =>
    asked.filter((q) => place(fuse([q.meaning, q.words].map((list) => list.filter(filter(q)))), q.wanted) <= 5).length;
  for (const kind of ["number", "words"]) {
    const asked = questions.filter((q) => q.kind === kind);
    console.log(`  ${kind.padEnd(6)} right text in the best five: no filter ${in_five(asked, () => () => true)}, always filter ${in_five(asked, () => fits("Arden", 2026))}, filter with the rule ${in_five(asked, (q) => filter_for(q.ask, order))}, of ${asked.length}`);
  }

  console.log("\nThe same questions, no filter, before and after sorting");
  for (const kind of ["number", "words"]) {
    const asked = questions.filter((q) => q.kind === kind);
    const before = asked.map((q) => place(fuse([q.meaning, q.words]), q.wanted));
    const after = asked.map((q) => place(rerank(q.ask, fuse([q.meaning, q.words])), q.wanted));
    const count = (places, most) => places.filter((p) => p <= most).length;
    console.log(`  ${kind.padEnd(6)} ${asked.length}: ${[1, 3, 5].map((n) => `best ${n}: ${count(before, n)} -> ${count(after, n)}`).join(", ")}`);
    if (kind === "words") {
      console.log(`         by meaning alone: ${[1, 3, 5].map((n) => `best ${n}: ${count(asked.map((q) => place(q.meaning, q.wanted)), n)}`).join(", ")}`);
      asked.forEach((q, n) => before[n] !== after[n] && console.log(`    ${before[n]} -> ${after[n]}  ${q.ask}`));
    }
  }
  console.log(`\n${pages.filter(({ lamp }) => !lamp).length} of ${pages.length} help pages are about every lamp`);
}
