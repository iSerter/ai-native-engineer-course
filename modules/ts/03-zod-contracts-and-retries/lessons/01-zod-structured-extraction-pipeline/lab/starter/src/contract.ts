import * as z from "zod";

export const MAX_POINTS = 4;
export const MAX_MISSING = 3;

/** The words of a text, without punctuation and capitals. */
export const wordsIn = (text: string) => text.toLowerCase().replace(/[’‘]/g, "'").match(/[\p{L}\p{N}]+(?:[.,'][\p{L}\p{N}]+)*/gu) ?? [];

/**
 * What a reply must look like. The types, the schema for the model and the check all come from here.
 *
 * TODO 2: only the types are right so far. Add the rules, and describe every field with .describe():
 * - claim: one short sentence in the model's own words
 * - document: the ID of the document it comes from
 * - quote: the exact words in that document that show it, at least two words (use wordsIn and .refine() with a message)
 * - points: the points that answer the question, the most important first, at most MAX_POINTS
 * - missing: what the question asks for and the documents don't say, at most MAX_MISSING
 * No text may be empty or only spaces: .trim().min(1)
 */
export const Point = z.object({
  claim: z.string(),
  document: z.string(),
  quote: z.string(),
});
export const Reading = z.object({
  points: z.array(Point),
  missing: z.array(z.string()),
});
export type Point = z.infer<typeof Point>;
export type Reading = z.infer<typeof Reading>;

/** The model's answer is only text until this function has looked at it. */
export const readReply = (reply: unknown): Reading | null => Reading.safeParse(reply).data ?? null;
