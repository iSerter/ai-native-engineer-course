import { createHash } from "node:crypto";
import { eq, lt } from "drizzle-orm";
import type { Reading } from "./contract.ts";
import type { Document, Person } from "./data.ts";
import type { Database } from "./db/open.ts";
import { readings } from "./db/schema.ts";
import { VERSION } from "./model.ts";
import { storable } from "./reports.ts";

/** Replies that we have paid for already. */
export type Cache = { /** The models that we ask. Another model gives another answer. */ models: string; find: (key: string) => Promise<Reading | null>; save: (key: string, day: string, reading: Reading) => Promise<void> };

/** Everything that the reply depends on. If one of these is different, it's another question. The day is in here too, so that a bad answer is gone tomorrow. */
export function keyOf(day: string, person: Person, question: string, read: Document[], models: string, version = VERSION): string {
  const words = question.toLowerCase().split(/\s+/).filter(Boolean).join(" ");
  return createHash("sha256").update(JSON.stringify([day, person.team, words, models, version, read.map(({ id, title, text }) => [id, title, text])])).digest("hex");
}

export const cacheIn = (db: Database, models = "saved replies"): Cache => ({
  models,
  find: async (key) => (await db.select().from(readings).where(eq(readings.key, key)))[0]?.reading ?? null,
  async save(key, day, reading) {
    await db.delete(readings).where(lt(readings.day, day)); // nobody can find them any more
    await db.insert(readings).values({ key, day, reading: storable(reading) }).onConflictDoNothing();
  },
});
