import { and, eq, sql } from "drizzle-orm";
import type { Person } from "./data.ts";
import type { Database } from "./db/open.ts";
import { usage } from "./db/schema.ts";
import type { Envelope } from "./envelope.ts";
import type { Attempt } from "./llm/types.ts";

/** Rule 1: what one person can use in a day. A brief needs about 2,000 tokens, and a report about 13,000. So a free day has room for three reports. */
export const TOKENS_A_DAY = { free: 50_000, pro: 500_000 };
/** We can't know what a report will need. We have measured one, with 12,683 tokens, so this is a first guess. Check it with your traces. */
export const FOR_A_REPORT = 20_000;

export type Limit = {
  /** Before the work: takes this many tokens, or returns false if there aren't enough left. */
  reserve: (person: Person, day: string, size: number) => Promise<boolean>;
  /** After the work: puts the real number in the place of the reserved one. If it was our fault, the real number is 0. */
  settle: (person: Person, day: string, size: number, used: number) => Promise<void>;
};
export const noLimit: Limit = { reserve: async () => true, settle: async () => {} };

/** In the database, so that a restart forgets nothing, and all copies of Atlas count together. */
export const limitIn = (db: Database, tokensADay = TOKENS_A_DAY): Limit => ({
  async reserve(person, day, size) {
    // TODO 2: this lets everybody do as much as they like.
    // - Return false if `size` alone is more than this plan has for a day: tokensADay[person.plan].
    // - Insert a row into `usage`. If the person has one for this day, onConflictDoUpdate() adds `size` to it, but only `setWhere` the sum isn't more than the limit.
    // - One statement has to do both, look and count. .returning() gives you no row if there wasn't enough left.
    return true;
  },
  async settle(person, day, size, used) {
    // TODO 2: this never puts the real number in the place of the reserved one. Add `used - size` to the row of this person and this day.
  },
});

/** Reserves for a request that has a deadline. If the request ends while the database is still working, the tokens go back. */
export async function reserveIn(envelope: Envelope, limit: Limit, person: Person, day: string, size: number): Promise<boolean> {
  const reserving = limit.reserve(person, day, size);
  try {
    return await envelope.wait(reserving);
  } catch (error) {
    void reserving.then((taken) => (taken ? limit.settle(person, day, size, 0) : undefined)).catch(() => {});
    throw error;
  }
}

/** These calls never reached a model. */
const REFUSED = /^(http \d+|no credit|no connection)$/;
/** What these calls have used. A call that was stopped has no numbers. If no call has any, `otherwise` counts, but only if a model can have worked. */
export function usedIn(attempts: Attempt[], otherwise = 0): number {
  const sum = attempts.reduce((sum, one) => sum + one.tokensIn + one.tokensOut, 0);
  return sum || (attempts.length > 0 && attempts.every((one) => REFUSED.test(one.result)) ? 0 : otherwise);
}
