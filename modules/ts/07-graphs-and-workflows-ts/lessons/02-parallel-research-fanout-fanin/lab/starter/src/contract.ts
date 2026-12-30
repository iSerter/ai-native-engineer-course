import * as z from "zod";

export const MAX_POINTS = 4;
export const MAX_MISSING = 3;
/** The page shows each claim on one line. */
export const MAX_CLAIM_WORDS = 12;

/** The words of a text, without punctuation and capitals. */
export const wordsIn = (text: string) => text.toLowerCase().replace(/[’‘]/g, "'").match(/[\p{L}\p{N}]+(?:[.,'][\p{L}\p{N}]+)*/gu) ?? [];

/** What a reply must look like. The types, the schema for the model and the check all come from here. */
export const Point = z.object({
  claim: z.string().trim().min(1).refine((claim) => wordsIn(claim).length <= MAX_CLAIM_WORDS, `at most ${MAX_CLAIM_WORDS} words`).describe("one short sentence in your own words"),
  document: z.string().trim().min(1).describe("the ID of the document it comes from"),
  quote: z.string().refine((quote) => wordsIn(quote).length > 1, "at least two words").describe("the exact words in that document that show it"),
});
export const Reading = z.object({
  points: z.array(Point).max(MAX_POINTS).describe("the points that answer the question, the most important first"),
  missing: z.array(z.string().trim().min(1)).max(MAX_MISSING).describe("what the question asks for and the documents don't say"),
});
export type Point = z.infer<typeof Point>;
export type Reading = z.infer<typeof Reading>;

/** The model's answer is only text until this function has looked at it. */
export const readReply = (reply: unknown): Reading | null => Reading.safeParse(reply).data ?? null;
