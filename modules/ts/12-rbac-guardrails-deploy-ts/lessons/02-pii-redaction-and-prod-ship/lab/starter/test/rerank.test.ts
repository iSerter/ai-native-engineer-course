import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout } from "node:timers/promises";
import { Known } from "../src/errors.ts";
import type { Document } from "../src/data.ts";
import { localScore, rerank, savedScore, type Score } from "../src/rerank.ts";
import { asInTexts } from "../src/words.ts";

const found = ["A", "B", "C", "D"].map((id): Document => ({ id, team: "support", title: id, text: id }));
async function sort(score: Score, waitMs = 50) {
  const problems: string[] = [], sorted = await rerank(score, "a question", found, (problem) => problems.push(problem), waitMs);
  return { ids: sorted.map((one) => one.id).join(" "), problems };
}

test("the best score comes first, and with the same score the order of the search stays", async () => {
  assert.deepEqual(await sort(async () => [-11.2, 3, -0.5, 3]), { ids: "B D C A", problems: [] });
  assert.equal(found.map((one) => one.id).join(" "), "A B C D", "the list that it got is still the same");
});

test("without a usable answer in time, the order of the search stays, and the log says why", async () => {
  const bad: [Score, RegExp][] = [
    [async () => { throw new Known("connection refused"); }, /connection refused/],
    [() => new Promise(() => {}), /too slow/],
    [async () => [1, 2, 3], /./],
    [async () => [1, 2, 3, 4, 5], /./],
    [async () => [1, NaN, 3, 4], /./],
    [async () => [1, Infinity, 3, 4], /./],
  ];
  for (const [score, why] of bad) {
    const { ids, problems } = await sort(score);
    assert.equal(ids, "A B C D");
    assert.equal(problems.length, 1);
    assert.match(problems[0]!, why);
  }
});

test("it waits as long as it is told", async () => {
  const slow: Score = async () => { await setTimeout(60); return [1, 2, 3, 4]; };
  assert.equal((await sort(slow, 20)).ids, "A B C D");
  assert.equal((await sort(slow, 2_000)).ids, "D C B A");
});

test("a part number gets the spelling of the documents", () => {
  assert.equal(asInTexts("Do you have SH4471 or cb 7206?"), "Do you have SH-4471 or CB-7206?");
  for (const kind of ["SH", "BS", "SW", "CB", "RG"]) assert.equal(asInTexts(`${kind}1234`), `${kind}-1234`);
  for (const written of ["SH-4471", "sh 4471", "SH4471", "SH\u20134471", "SH - 4471"]) assert.equal(asInTexts(`Do you have ${written}?`), "Do you have SH-4471?");
  for (const text of ["It broke in 2026", "my 2026 Arden", "WASH 4471"]) assert.equal(asInTexts(text), text);
});

test("the saved scores are only for the questions of this lab", async () => {
  await assert.rejects(savedScore()("Is it raining?", found), /no saved scores/);
  assert.equal(typeof localScore, "function");
});
