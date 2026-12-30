import type { Document } from "./data.ts";

/** What code can say about a sentence, its quote and the document. Whether the sentence is true is for a person to decide. */

const WORD = /[\p{L}\p{N}]+(?:[.,'’‘][\p{L}\p{N}]+)*/gu;
const plain = (word: string) => word.toLowerCase().replace(/[’‘]/g, "'");

/** Where the quote is in the text, so that the page can mark it. Like quoteIn(), it compares words, because a model may change commas and capitals. */
export function findQuote(quote: string, text: string): { start: number; end: number } | null {
  // TODO 1: this finds the quote only if every comma, capital and space is the same. But quoteIn() has accepted quotes with other ones.
  // - `quote.matchAll(WORD)` gives the words of the quote. Make each one plain(). Do the same with the text, but keep its matches, because each
  //   match knows its place: `match[0]` is the word, and `match.index` is where it starts.
  // - Find the first place where all words of the quote follow each other. Compare them with plain().
  // - `start` is where the first of these words starts in the text, and `end` is where the last one ends.
  // - If the quote has no words, or isn't there, return null.
  const start = text.indexOf(quote);
  return start < 0 ? null : { start, end: start + quote.length };
}

const SMALL = "zero one two three four five six seven eight nine ten eleven twelve".split(" ");
/** The numbers of a text, also those that are written as words: ["41", "5400", "three"]. */
const numbersIn = (text: string) => [...(text.match(/\d+(?:[.,]\d+)*/g) ?? []).map((one) => one.replace(/,(?=\d{3})/g, "")), ...text.toLowerCase().split(/\P{L}+/u).filter((word) => SMALL.includes(word))];
/** "three" and "3" are the same number. */
const valueOf = (one: string) => (SMALL.includes(one) ? String(SMALL.indexOf(one)) : one);

/** The numbers of a sentence that are nowhere in its document. The model may have calculated them, or made them up. "One" is often no number, as in "no one", so it doesn't count. */
export function unknownNumbers(claim: string, { title, text }: Pick<Document, "title" | "text">): string[] {
  // TODO 2: return the numbers of the claim that neither the title nor the text of the document has, each one only once.
  // - `numbersIn(text)` returns the numbers of a text, such as ["41", "5400", "three"]. `valueOf("three")` is "3", and `valueOf("41")` is "41".
  //   Compare the values, but return the number as the claim has it.
  // - Leave out "one" in the claim. It's often no number, as in "no one".
  // - Compare whole numbers. If the document says 180, then 18 isn't there.
  return [];
}
