import * as z from "zod";
import { wordsIn } from "./contract.ts";
import type { Document } from "./data.ts";
import { problemsOf } from "./rules.ts";

export const MAX_WORDS = 80;

/** What the writer sends. */
export const Draft = z.object({ report: z.string().trim().min(1).describe("the report as plain text") });
/** What the critic sends. An empty list means that it found nothing. */
export const Critique = z.object({
  goes_too_far: z.array(z.object({
    statement: z.string().trim().min(1).describe("the exact words of the report"),
    why: z.string().trim().min(1).describe("one short sentence"),
  })),
});
export type Objection = z.infer<typeof Critique>["goes_too_far"][number];

const SOURCE = /\[([^\]]*)\]/g;
const SMALL = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const plain = (text: string) => wordsIn(text.replace(SOURCE, " "));
const sourcesIn = (text: string) => Array.from(text.matchAll(SOURCE), (match) => match[1]!);
/** Cuts a draft behind each source, so that every statement stays together with the documents that it names. */
const statementsIn = (draft: string) => draft.split(/(?<=\])(?!\s*\[)/);

/** What code can know about a draft without a model. The writer reads these lines, so they say what is wrong. */
export function problemsInDraft(draft: string, documents: Document[]): string[] {
  const problems: string[] = [], length = plain(draft).length;
  if (length > MAX_WORDS) problems.push(`it has ${length} words, and ${MAX_WORDS} is the limit`);
  if (sourcesIn(draft).length === 0) problems.push("no statement has a source, such as [D1]");
  for (const source of sourcesIn(draft)) if (!documents.some((one) => one.id === source)) problems.push(`[${source}] is not one of the documents`);
  // TODO 1: every number in a statement has to be in a document that this statement names, in its title or its text.
  // - statementsIn(draft) gives the statements, sourcesIn(statement) the IDs in it, and plain(statement) its words without the IDs.
  // - If a statement names none of our documents, look in all of them.
  // - A number is a word that begins with a digit. "3" is fine too if the document says "three": SMALL[3] is "three".
  // - Say which number, and where it isn't: `the number 23 is not in D1`. With two documents, write `D1 or D2`.
  return [...new Set(problems)];
}

/** A critic can also make things up. Its objection counts only if the statement is really in the draft. */
export function problemsInCritique(reply: unknown, draft: string): string[] {
  const { data, error } = Critique.safeParse(reply);
  if (error) return problemsOf(error);
  const text = ` ${plain(draft).join(" ")} `;
  return data.goes_too_far.flatMap(({ statement }, index) => (text.includes(` ${plain(statement).join(" ")} `) ? [] : [`goes_too_far.${index}.statement: not the exact words of the report`]));
}
