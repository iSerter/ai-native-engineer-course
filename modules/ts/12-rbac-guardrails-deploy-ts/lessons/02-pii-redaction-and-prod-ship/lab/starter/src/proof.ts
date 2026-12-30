import type { Document } from "./data.ts";

/** What code can say about a sentence, its quote and the document. Whether the sentence is true is for a person to decide. */

const WORD = /[\p{L}\p{N}]+(?:[.,'’‘][\p{L}\p{N}]+)*/gu;
const plain = (word: string) => word.toLowerCase().replace(/[’‘]/g, "'");

/** Where the quote is in the text, so that the page can mark it. Like quoteIn(), it compares words, because a model may change commas and capitals. */
export function findQuote(quote: string, text: string): { start: number; end: number } | null {
  const wanted = [...quote.matchAll(WORD)].map(([word]) => plain(word)), words = [...text.matchAll(WORD)];
  const first = words.findIndex((_, at) => wanted.every((word, next) => words[at + next] && plain(words[at + next]![0]) === word));
  if (wanted.length === 0 || first < 0) return null;
  const last = words[first + wanted.length - 1]!;
  return { start: words[first]!.index, end: last.index + last[0].length };
}

const SMALL = "zero one two three four five six seven eight nine ten eleven twelve".split(" ");
/** The numbers of a text, also those that are written as words: ["41", "5400", "three"]. */
const numbersIn = (text: string) => [...(text.match(/\d+(?:[.,]\d+)*/g) ?? []).map((one) => one.replace(/,(?=\d{3})/g, "")), ...text.toLowerCase().split(/\P{L}+/u).filter((word) => SMALL.includes(word))];
/** "three" and "3" are the same number. */
const valueOf = (one: string) => (SMALL.includes(one) ? String(SMALL.indexOf(one)) : one);

/** The numbers of a sentence that are nowhere in its document. The model may have calculated them, or made them up. "One" is often no number, as in "no one", so it doesn't count. */
export function unknownNumbers(claim: string, { title, text }: Pick<Document, "title" | "text">): string[] {
  const known = new Set(numbersIn(`${title} ${text}`).map(valueOf));
  return [...new Set(numbersIn(claim))].filter((one) => one !== "one" && !known.has(valueOf(one)));
}
