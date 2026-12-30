import * as z from "zod";
import { wordsIn } from "./contract.ts";
import type { Document } from "./data.ts";
import { problemsOf } from "./rules.ts";

export const MAX_WORDS = 80;

/** The most parts of a request. They run at the same time, so this is also how many models we ask at once for one report. */
export const MAX_PARTS = 3;
/** What the planner sends. */
export const Questions = z.object({ questions: z.array(z.string().trim().min(1).max(200)).min(1).max(MAX_PARTS).describe("the questions to look up") });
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
  for (const statement of statementsIn(draft)) {
    const named = documents.filter((one) => sourcesIn(statement).includes(one.id)), from = named.length > 0 ? named : documents;
    const known = new Set(from.flatMap((one) => wordsIn(`${one.title} ${one.text}`)));
    for (const word of plain(statement)) if (/^\d/.test(word) && !known.has(word) && !known.has(SMALL[Number(word)] ?? "")) problems.push(`the number ${word} is not in ${from.map((one) => one.id).join(" or ")}`);
  }
  return [...new Set(problems)];
}

/** Are these words in the text? Capitals, punctuation and sources such as [D1] don't matter. */
export const says = (text: string, statement: string) => ` ${plain(text).join(" ")} `.includes(` ${plain(statement).join(" ")} `);

/** A critic can also make things up. Its objection counts only if the statement is really in the draft. */
export function problemsInCritique(reply: unknown, draft: string): string[] {
  const { data, error } = Critique.safeParse(reply);
  if (error) return problemsOf(error);
  return data.goes_too_far.flatMap(({ statement }, index) => (says(draft, statement) ? [] : [`goes_too_far.${index}.statement: not the exact words of the report`]));
}
