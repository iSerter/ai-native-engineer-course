import type { ZodError } from "zod";
import { Reading, wordsIn, type Point } from "./contract.ts";
import type { Document, Person } from "./data.ts";

export const BRIEFS_A_DAY = { free: 3, pro: 50 };

/** Rule 2: a document of another team never reaches the prompt. The library in the database has the same rule in its SQL. */
export const readableBy = (person: Person, documents: Document[]) => documents.filter((document) => document.team === person.team);

/** Rule 1: counts briefs. `reserve` checks and counts in one step, so two requests at once can't both take the last one. */
export class DailyLimit {
  private used = new Map<string, number>();

  reserve(person: Person, day: string): boolean {
    const key = `${person.id} ${day}`, used = this.used.get(key) ?? 0;
    if (used >= BRIEFS_A_DAY[person.plan]) return false;
    this.used.set(key, used + 1);
    return true;
  }
  /** A brief that failed doesn't count. */
  giveBack(person: Person, day: string) {
    const key = `${person.id} ${day}`;
    this.used.set(key, Math.max(0, (this.used.get(key) ?? 0) - 1));
  }
}

/** Rule 4: the quote must really be in the document. It compares whole words, so "1 of 18" isn't found in "41 of 180". */
export function quoteIn(quote: string, text: string): boolean {
  const wanted = wordsIn(quote);
  return wanted.length > 1 && ` ${wordsIn(text).join(" ")} `.includes(` ${wanted.join(" ")} `);
}

/** Only code writes sources, so a "[D4]" in the model's own words is removed. */
export const withoutSources = (claim: string) => claim.replace(/\s*\[[^\]]*\]/g, "").trim().replace(/[.\s]+$/, "");

/** A point holds if it says something, and its quote is in the document that it names. */
export const holds = (point: Point, documents: Document[]) =>
  withoutSources(point.claim) !== "" && documents.some((document) => document.id === point.document && quoteIn(point.quote, document.text));

/** The place and the rule of every problem that Zod found. `whole` is the name for all of it. */
export const problemsOf = (error: ZodError | undefined, whole = "reply") => (error?.issues ?? []).map((issue) => `${issue.path.join(".") || whole}: ${issue.message}`);

/**
 * What is wrong with this reply? An empty list means that it is good enough: it fits the contract, and if it makes points, one of them holds.
 * The next model gets these lines as instructions, and they are in our record. So they never repeat words from the reply.
 */
export function problemsIn(reply: unknown, documents: Document[]): string[] {
  const { data, error } = Reading.safeParse(reply);
  if (error) return problemsOf(error);
  if (data.points.some((point) => holds(point, documents))) return [];
  return data.points.map((_, index) => `points.${index}.quote: not the exact words of the document that it names`);
}
