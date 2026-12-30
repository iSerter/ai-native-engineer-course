import assert from "node:assert/strict";
import { test } from "node:test";
import { documents } from "../src/data.ts";
import { MAX_WORDS, problemsInCritique, problemsInDraft } from "../src/draft.ts";

const problems = (draft: string) => problemsInDraft(draft, documents.slice(0, 3));

test("TODO 1: a number has to be in the document that the statement names", () => {
  assert.deepEqual(problems("In November, 41 of 180 messages (about 23%) were about late parcels [D1]."), ["the number 23 is not in D1"]);
  const elsewhere = problems("41 of 180 messages were about late parcels [D1]. Of 22 lamps, 9 had a cracked shade (41% of returns) [D3].");
  assert.deepEqual(elsewhere, ["the number 41 is not in D3"], "it is in D1, but this statement is about D3");
  assert.deepEqual(problems("Late parcels [D1]. 41 of 180 messages and 22 returned lamps [D1][D3]."), [], "a statement can name two documents");
  assert.equal(problems("Late parcels [D1]. In all, 63 cases.").length, 1, "without a source, it has to be in any of them");
  assert.deepEqual(problems("Late parcels and 63 returned lamps [D1][D3]."), ["the number 63 is not in D1 or D3"]);
  assert.deepEqual(problems("Late parcels [D1]. 22 lamps came back."), []);
  assert.equal(problems("5 of 23 and again 23 [D1].").length, 2, "each number once");
});

test("TODO 1: numbers in titles and small numbers in words are known too", () => {
  assert.deepEqual(problems("In week 47, 3 customers said that they would order again [D2]."), []);
  assert.deepEqual(problems("In week 48, 4 customers said that they would order again [D2].").length, 2);
});

test("a draft has a limit, and names only documents that it got", () => {
  const words = (count: number) => `${"word ".repeat(count)}[D1].`;
  assert.deepEqual(problems(words(MAX_WORDS)), []);
  assert.deepEqual(problems(words(MAX_WORDS + 1)), [`it has ${MAX_WORDS + 1} words, and ${MAX_WORDS} is the limit`]);
  assert.match(problems("Late parcels are common.").join(), /source/);
  assert.match(problems("Late parcels [D1]. They cost a lot [D4].").join(), /\[D4\]/, "D4 belongs to another team, so nobody gave it to the writer");
});

test("an objection counts only if its statement is in the report", () => {
  const draft = "Late parcels were the main complaint [D1]. One customer asked for a delivery on Saturdays [D2].", why = "D1 doesn't say so.";
  const check = (statement: string) => problemsInCritique({ goes_too_far: [{ statement, why }] }, draft);
  assert.deepEqual(check("Late parcels were the main complaint"), []);
  assert.deepEqual(check("late parcels were the main complaint [D1]."), [], "sources, capitals and full stops don't matter");
  assert.match(check("Late parcels were the biggest complaint").join(), /goes_too_far\.0/);
  assert.deepEqual(problemsInCritique({ goes_too_far: [] }, draft), []);
  for (const reply of [null, {}, { goes_too_far: [{ statement: "" }] }, "none"]) assert(problemsInCritique(reply, draft).length > 0);
});
