import assert from "node:assert/strict";
import { test } from "node:test";
import { findQuote, unknownNumbers } from "../src/proof.ts";
import { quoteIn } from "../src/rules.ts";

const TEXT = "41 of 180 messages in November were about late parcels. Three customers said: “We'd order again.” The tray costs 1,200 dollars, or 4.5 a piece.";
const numbers = (claim: string) => unknownNumbers(claim, { title: "Call notes, week 47", text: TEXT });
const marked = (quote: string, text = TEXT) => { const at = findQuote(quote, text); return at && text.slice(at.start, at.end); };

test("TODO 1: the quote is found, with its exact place in the text", () => {
  assert.equal(marked("41 of 180 messages"), "41 of 180 messages");
  assert.equal(marked("Three customers said"), "Three customers said");
  assert.equal(marked("4.5 a piece"), "4.5 a piece", "at the very end");
});
test("TODO 1: other commas, capitals and spaces don't matter, and the page marks the words of the document", () => {
  assert.equal(marked("  about LATE parcels, three\ncustomers said "), "about late parcels. Three customers said");
  assert.equal(marked("we’d order again"), "We'd order again");
});
test("TODO 1: only whole words, and all of them in a row", () => {
  for (const quote of ["1 of 180", "41 of 18", "41 messages", "late parcels were", "4.5 a piece and more", "", " … "]) assert.equal(marked(quote), null, quote);
});
test("TODO 1: a false start doesn't hide the right place", () => {
  assert.equal(marked("very late today", "It was very very late today."), "very late today");
});
test("TODO 1: letters of every language", () => {
  assert.equal(marked("öl für größere", "Das Öl für größere Lampen"), "Öl für größere");
});
test("TODO 1: it finds what quoteIn() has accepted", () => {
  for (const quote of ["41 of 180 messages in November", "were about late parcels. Three customers", "The tray costs 1,200 dollars"]) assert.deepEqual([quoteIn(quote, TEXT), marked(quote) !== null], [true, true], quote);
});

test("TODO 2: a number that the document doesn't have is found", () => {
  assert.deepEqual(numbers("About 22% of messages were late parcels"), ["22"]);
  assert.deepEqual(numbers("41 of 180 messages, so 23%, or 22.8"), ["23", "22.8"]);
});
test("TODO 2: a number of the document is fine, also if it is written in another way", () => {
  for (const claim of ["41 of 180 were late", "3 customers would order again", "It costs 1200 dollars", "It costs 1,200 dollars", "4.5 dollars", "Many were late"]) assert.deepEqual(numbers(claim), [], claim);
});
test("TODO 2: a part of a number is another number", () => {
  assert.deepEqual(numbers("18 messages, 1 tray, 200 dollars"), ["18", "1", "200"]);
});
test("TODO 2: a number can be a word, in the sentence and in the document", () => {
  assert.deepEqual(numbers("Three customers gave four reasons, and Eleven lamps came back"), ["four", "eleven"]);
  assert.deepEqual(numbers("No one asked, and one of them is the one who wrote"), [], "this word is often no number");
});
test("TODO 2: the model has read the title too", () => {
  assert.deepEqual(numbers("In week 47, three customers called"), []);
});
test("TODO 2: each number is named once", () => {
  assert.deepEqual(numbers("22 here and 22 there"), ["22"]);
});
