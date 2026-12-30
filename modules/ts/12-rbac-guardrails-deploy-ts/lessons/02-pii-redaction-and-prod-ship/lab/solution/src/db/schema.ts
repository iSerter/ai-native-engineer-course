import { bigint, boolean, index, integer, jsonb, pgTable, primaryKey, serial, text, timestamp, vector } from "drizzle-orm/pg-core";
import type { Sentence } from "../brief.ts";
import type { SavedResult } from "../briefs.ts";
import type { Reading } from "../contract.ts";
import type { Answer, Question, Report } from "../report.ts";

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
  /** The person has said no. */
  refused: boolean().notNull().default(false),
}, (table) => [index("drafts_person").on(table.person)]);

/** Every report that somebody asked for, and the queue of those that still need work. LangGraph has its own tables for the steps, see open.ts. */
export const reports = pgTable("reports", {
  id: text().primaryKey(),
  person: text().notNull(),
  request: text().notNull(),
  created: bigint({ mode: "number" }).notNull(),
  /** The version of the workflow that the last start used. */
  version: text(),
  starts: integer().notNull().default(0),
  /** The daily limit counts it on this day. */
  day: text().notNull().default(""),
  /** The colleague who gets the report by mail, if the person wants that. */
  recipient: text(),
  /** Only "queued" and "running" need a worker. "waiting" means that a person has to answer first. */
  status: text().$type<"queued" | "running" | "waiting" | "finished">().notNull().default("queued"),
  /** The worker that has this report now, and for how long. */
  lease: text(),
  leaseUntil: timestamp("lease_until", { withTimezone: true }),
  /** What we ask the person, since when, and the answer. */
  asks: jsonb().$type<Question>(),
  askedAt: timestamp("asked_at", { withTimezone: true }),
  answer: text().$type<Answer>(),
  /** When we first tried to send the mail. */
  sendingSince: timestamp("sending_since", { withTimezone: true }),
  /** The place in the trace of the request that put this report into the queue. The worker goes on from there. */
  trace: text(),
  /** What all its model calls have used so far. */
  tokens: integer().notNull().default(0),
  /** Empty until the report is finished. */
  result: jsonb().$type<Report>(),
}, (table) => [index("reports_person").on(table.person)]);

/** How many tokens a person has used on a day. */
export const usage = pgTable("usage", { person: text().notNull(), day: text().notNull(), tokens: integer().notNull() }, (table) => [primaryKey({ columns: [table.person, table.day] })]);
/** Replies that we can use again, see cache.ts. */
export const readings = pgTable("readings", { key: text().primaryKey(), day: text().notNull(), reading: jsonb().$type<Reading>().notNull() });

/** Numbers that we change while Atlas runs, such as the percent of a rollout. */
export const settings = pgTable("settings", { name: text().primaryKey(), value: integer().notNull() });

/** Every finished brief. What a person can change in it is in brief_versions. */
export const briefs = pgTable("briefs", {
  id: text().primaryKey(),
  person: text().notNull(),
  question: text().notNull(),
  result: jsonb().$type<SavedResult>().notNull(),
});

/** Nobody changes or deletes a row here. Each change is a new version, and so is taking one back. */
export const briefVersions = pgTable("brief_versions", {
  brief: text().notNull().references(() => briefs.id),
  version: integer().notNull(),
  points: jsonb().$type<Sentence[]>().notNull(),
  /** The version that Undo goes back to. The first version has none. */
  before: integer(),
}, (table) => [primaryKey({ columns: [table.brief, table.version] })]);

export const connections = pgTable("connections", { person: text().primaryKey(), state: text(), verifier: text(), discovery: text(), tokens: text() });
