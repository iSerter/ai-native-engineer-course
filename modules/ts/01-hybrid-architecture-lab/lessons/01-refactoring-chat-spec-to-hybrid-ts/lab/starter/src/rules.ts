import type { Document, Person } from "./data.ts";

export const BRIEFS_A_DAY = { free: 3, pro: 50 };
export const MAX_POINTS = 4;
export const MAX_MISSING = 3;

/** Rule 2: a document of another team never reaches the prompt. */
export function readableBy(person: Person, documents: Document[]): Document[] {
  return documents; // TODO 1: only the documents of this person's team
}

/** Rule 1: counts briefs. `reserve` checks and counts in one step, so two requests at once can't both take the last one. */
export class DailyLimit {
  reserve(person: Person, day: string): boolean {
    return true; // TODO 2: false if the limit is reached, otherwise count this brief
  }
  /** A brief that failed doesn't count. */
  giveBack(person: Person, day: string) {
    // TODO 2: take the brief off the count again
  }
}

/** Rule 4: the quote must really be in the document. Capitals and spacing don't matter, and one word is not enough. */
export function quoteIn(quote: string, text: string): boolean {
  return true; // TODO 3
}
