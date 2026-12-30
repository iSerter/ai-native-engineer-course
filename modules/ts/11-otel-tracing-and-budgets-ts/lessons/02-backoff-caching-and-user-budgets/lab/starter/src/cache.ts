import { createHash, randomUUID } from "node:crypto";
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
  // TODO 3: this key is never the same, so nothing is ever found.
  // - Make it from everything that the answer depends on: the day, the person's team, the question, `models`, `version`, and the ID, the title and the text of every document that was read.
  // - "Which parcels?" and " which  PARCELS?" are the same question. So use small letters, and one space between the words.
  // - JSON.stringify() a list of all this, and hash it: createHash("sha256").update(text).digest("hex").
  return randomUUID();
}

export const cacheIn = (db: Database, models = "saved replies"): Cache => ({
  models,
  find: async (key) => (await db.select().from(readings).where(eq(readings.key, key)))[0]?.reading ?? null,
  async save(key, day, reading) {
    await db.delete(readings).where(lt(readings.day, day)); // nobody can find them any more
    await db.insert(readings).values({ key, day, reading: storable(reading) }).onConflictDoNothing();
  },
});
