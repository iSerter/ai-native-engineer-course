import { and, eq, getTableColumns, sql } from "drizzle-orm";
import type { Document, Person } from "./data.ts";
import type { Database } from "./db/open.ts";
import { documents } from "./db/schema.ts";
import type { Embed } from "./embed.ts";
import { readableBy } from "./rules.ts";
import { within } from "./within.ts";
import { asWords } from "./words.ts";

const { embedding: _, words: __, ...columns } = getTableColumns(documents);
/** How many texts each search hands over. With more, texts that are somewhere in both lists push out the best one of a single list. */
export const KEEP = 10;

/** The search by words is quick, so don't let anybody wait long for a vector. */
export const WAIT_MS = 1_000;

/** All documents of the shop. Every question to it names the person, so nobody can forget rule 2: a document of another team never leaves the database. */
export type Library = {
  find: (person: Person, id: string) => Promise<Document | null>;
  /** The best documents for this question, the best one first. */
  search: (person: Person, question: string, limit?: number) => Promise<Document[]>;
};

/** A small library without a database, for tests. Its search returns everything that the person can read. */
export const libraryOf = (all: Document[]): Library => ({
  find: async (person, id) => readableBy(person, all).find((one) => one.id === id) ?? null,
  search: async (person, _question, limit = 5) => readableBy(person, all).slice(0, limit),
});

export function libraryIn(db: Database, embed: Embed): Library {
  return {
    find: async (person, id) => (await db.select(columns).from(documents).where(and(eq(documents.id, id), eq(documents.team, person.team))))[0] ?? null,

    async search(person, question, limit = 5) {
      const words = asWords(question);
      // `<@>` is the BM25 score below zero, so the best one comes first, and 0 means that no word fits.
      // TODO 2: this takes the best ten of all teams, and only then throws away what the person can't read. If the managers write a lot
      // about parcels, Mia gets a short list, or nothing. Put the team into the search itself, with WHERE. Then you don't need readableBy here.
      // TODO 3: this finds only texts that share a word with the question. Add a second search, by meaning:
      // - `await embed(question)` gives a vector. `embedding <=> ${JSON.stringify(vector)}::vector` is how far apart two meanings are: the smallest is the best.
      // - It needs the same WHERE and the same LIMIT.
      // - Merge the two lists by place. A text gets 1.0 / (60 + place) points from each list that it is in. Its place is row_number() OVER (ORDER BY score, id).
      // - Without a vector, the search by words goes on alone. Do the same if embed() fails or needs more than WAIT_MS (see within.ts).
      const byWords = sql`SELECT id, words <@> to_bm25query(${words}, 'documents_words') AS score FROM documents ORDER BY score LIMIT ${KEEP}`;
      const { rows } = await db.execute<Document>(sql`SELECT id, team, title, text FROM (${byWords}) AS found JOIN documents USING (id) WHERE score < 0 ORDER BY score, id`);
      return readableBy(person, rows).slice(0, limit);
    },
  };
}
