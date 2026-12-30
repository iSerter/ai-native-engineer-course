import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import type { Person } from "./data.ts";
import type { Database } from "./db/open.ts";
import { settings } from "./db/schema.ts";
import { CURRENT, NEXT, type PromptOf } from "./model.ts";

/** The new prompt has this name in the settings, and its value is the percent of people who get it. */
export const ROLLOUT = "brief-next";

/** Gives everybody a place from 0 to 99, always the same one. The name of the rollout is part of it, so that the next one begins with other people. */
export function placeOf(rollout: string, person: Pick<Person, "id">): number {
  // TODO 3: this gives everybody the place 0. So with 1%, everybody would get the new prompt.
  // - Make a hash of the name of the rollout and the ID of the person, with createHash("sha256").
  // - Take a number from it, such as digest().readUInt32BE(), and return what is left after a division by 100.
  return 0;
}

/** We look at the number for every question. So a change works at once, in every copy, and without a new release. */
export const promptIn = (db: Database): PromptOf => async (person) => {
  const [row] = await db.select().from(settings).where(eq(settings.name, ROLLOUT)).catch(() => []); // if we can't read it, everybody gets the old prompt
  return placeOf(ROLLOUT, person) < (row?.value ?? 0) ? NEXT : CURRENT;
};

export async function setPercent(db: Database, percent: number) {
  await db.insert(settings).values({ name: ROLLOUT, value: percent }).onConflictDoUpdate({ target: settings.name, set: { value: percent } });
}
