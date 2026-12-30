import { bigint, index, integer, jsonb, pgTable, serial, text, vector } from "drizzle-orm/pg-core";
import type { Report } from "../report.ts";

/** The embedding model turns every text into this many numbers. */
export const DIMENSIONS = 384;

export const documents = pgTable("documents", {
  id: text().primaryKey(),
  team: text().notNull(),
  title: text().notNull(),
  text: text().notNull(),
  /** Title and text, written for the search by words. Only asWords() may fill this in. */
  words: text().notNull(),
  /** What the text means, for the search by meaning. */
  embedding: vector({ dimensions: DIMENSIONS }).notNull(),
  // 'simple' keeps every word as it is. 'english' would throw away words such as "on" and "off".
}, (table) => [index("documents_words").using("bm25", table.words).with({ text_config: "'simple'" })]);

export const drafts = pgTable("drafts", {
  /** Counts up, so that drafts keep their order. */
  row: serial().notNull(),
  id: text().primaryKey(),
  person: text().notNull(),
  title: text().notNull(),
  document: text().notNull(),
  quote: text().notNull(),
  asked: bigint({ mode: "number" }),
  created: text(),
}, (table) => [index("drafts_person").on(table.person)]);

/** Every report that somebody asked for. LangGraph has its own tables for the steps, see open.ts. */
export const reports = pgTable("reports", {
  id: text().primaryKey(),
  person: text().notNull(),
  request: text().notNull(),
  created: bigint({ mode: "number" }).notNull(),
  /** The version of the workflow that the last start used. */
  version: text(),
  starts: integer().notNull().default(0),
  /** Empty until the report is finished. */
  result: jsonb().$type<Report>(),
}, (table) => [index("reports_person").on(table.person)]);

export const connections = pgTable("connections", { person: text().primaryKey(), state: text(), verifier: text(), discovery: text(), tokens: text() });
