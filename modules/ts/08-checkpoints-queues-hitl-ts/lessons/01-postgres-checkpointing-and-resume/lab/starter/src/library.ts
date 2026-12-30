import { and, eq, getTableColumns, sql } from "drizzle-orm";
import type { Document, Person } from "./data.ts";
import type { Database } from "./db/open.ts";
import { documents } from "./db/schema.ts";
import type { Embed } from "./embed.ts";
import { readableBy } from "./rules.ts";
import { within } from "./within.ts";
import { CANDIDATES, rerank, type Score } from "./rerank.ts";
import { asInTexts, asWords } from "./words.ts";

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

export function libraryIn(db: Database, embed: Embed, score: Score, report: (problem: string) => void = () => {}): Library {
  return {
    find: async (person, id) => (await db.select(columns).from(documents).where(and(eq(documents.id, id), eq(documents.team, person.team))))[0] ?? null,

    async search(person, question, limit = 5) {
      const asked = asInTexts(question); // from here on, everything sees the spelling of the documents
      const vector = await within(WAIT_MS, embed(asked)).catch(() => null), mine = sql`team = ${person.team}`, words = asWords(asked);
      // `<=>` is how far apart two meanings are. `<@>` is the BM25 score below zero, so the best one comes first, and 0 means that no word fits.
      const byMeaning = sql`SELECT id, embedding <=> ${JSON.stringify(vector)}::vector AS score FROM documents WHERE ${mine} ORDER BY score LIMIT ${KEEP}`;
      const byWords = sql`SELECT id, words <@> to_bm25query(${words}, 'documents_words') AS score FROM documents WHERE ${mine} ORDER BY score LIMIT ${KEEP}`;
      const { rows } = await db.execute<Document>(sql`
        WITH by_words AS (SELECT id, row_number() OVER (ORDER BY score, id) AS place FROM (${byWords}) AS found WHERE score < 0),
          by_meaning AS (SELECT id, row_number() OVER (ORDER BY score, id) AS place FROM (${vector ? byMeaning : sql`SELECT '' AS id, 0 AS score WHERE false`}) AS found),
          merged AS (SELECT id, sum(1.0 / (60 + place)) AS points FROM (SELECT * FROM by_words UNION ALL SELECT * FROM by_meaning) AS lists GROUP BY id)
        SELECT id, team, title, text FROM merged JOIN documents USING (id) ORDER BY points DESC, id LIMIT ${Math.max(limit, CANDIDATES)}`);
      return (await rerank(score, asked, rows, report)).slice(0, limit);
    },
  };
}
