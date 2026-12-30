import { readFileSync } from "node:fs";
import { sql } from "drizzle-orm";
import { documents as notes, type Document } from "./data.ts";
import type { Database } from "./db/open.ts";
import { documents } from "./db/schema.ts";
import { savedVectors, unpack } from "./embed.ts";
import { asWords } from "./words.ts";

/** The team's notes, the shop's 23 help pages and its 400 spare parts. All of it is made up. */
export const seedDocuments = (): Document[] => [...notes, ...JSON.parse(readFileSync(new URL("../seed/shop.json", import.meta.url), "utf8"))];

/** Puts the shop's documents into the database. You can run it again: it writes only the documents that are new or different. */
export async function fillLibrary(db: Database, all = seedDocuments()) {
  const vectors = savedVectors().documents;
  const rows = all.map((one) => ({ ...one, words: asWords(`${one.title}. ${one.text}`), embedding: unpack(vectors[one.id]!) }));
  await db.insert(documents).values(rows).onConflictDoUpdate({
    target: documents.id,
    set: { team: sql`excluded.team`, title: sql`excluded.title`, text: sql`excluded.text`, words: sql`excluded.words`, embedding: sql`excluded.embedding` },
    // Leave a document alone if it is the same. BM25 can go on counting the old versions of a row, and then the places change.
    setWhere: sql`(documents.team, documents.title, documents.text, documents.words, documents.embedding) IS DISTINCT FROM (excluded.team, excluded.title, excluded.text, excluded.words, excluded.embedding)`,
  });
  await db.execute(sql`ANALYZE documents`); // PostgreSQL counts the rows, so that it knows when an index is worth it
}
