import { randomUUID } from "node:crypto";
import type { BaseCheckpointSaver } from "@langchain/langgraph";
import { and, desc, eq, sql } from "drizzle-orm";
import type { Person } from "./data.ts";
import type { Database } from "./db/open.ts";
import { reports } from "./db/schema.ts";
import { says } from "./draft.ts";
import { Known } from "./errors.ts";
import type { Answer, Question, Report } from "./report.ts";
import { whereWeAre } from "./telemetry/spans.ts";

export type Row = typeof reports.$inferSelect;

/** A worker has a report for this long, and renews it while it works. When a worker dies, nobody renews, and another one may take the report. */
export const LEASE_MS = 15_000;
/** After two days, nobody remembers what the question was about. */
export const ANSWER_HOURS = 48;

/** PostgreSQL refuses a zero character and half an emoji in JSON. A model can write both, and it must not cost us the report. */
export const storable = <T>(value: T): T => JSON.parse(JSON.stringify(value), (_, one) => (typeof one === "string" ? one.toWellFormed().replaceAll("\0", "") : one));

/**
 * Which reports there are, which of them need work, and the saved steps of those that aren't finished.
 * A worker that was away for too long may have lost its report to another one. So whatever a worker writes, it writes only while it has the lease.
 */
export class Reports {
  /** LangGraph writes the state of a report here after every step. Its `thread_id` is the ID of the report. */
  readonly steps: BaseCheckpointSaver;
  readonly leaseMs: number;
  private readonly db: Database;
  constructor(db: Database, steps: BaseCheckpointSaver, leaseMs = LEASE_MS) {
    this.db = db;
    this.steps = steps;
    this.leaseMs = leaseMs;
  }
  /** Puts a report into the queue. */
  async open(id: string, person: Person, request: string, day: string, recipient: Person | null = null): Promise<Row> {
    return (await this.db.insert(reports).values({ id, person: person.id, request, day, recipient: recipient?.id ?? null, created: Date.now(), trace: whereWeAre() }).returning())[0]!;
  }

  private readonly until = () => sql`now() + ${this.leaseMs} * interval '1 millisecond'`;
  private readonly mine = (id: string, lease: string) => and(eq(reports.id, id), eq(reports.lease, lease));

  /**
   * Gives the next report to a worker. Finding it and taking it is one statement, or two workers would find the same one.
   * The ones that began the fewest times come first. So a report that kills the process can't stop the others for long.
   */
  async take(lease: string): Promise<Row | null> {
    const next = sql`(SELECT id FROM reports WHERE status = 'queued' OR (status = 'running' AND lease_until < now()) ORDER BY starts, created LIMIT 1 FOR UPDATE SKIP LOCKED)`;
    return (await this.db.update(reports).set({ status: "running", lease, leaseUntil: this.until(), starts: sql`${reports.starts} + 1` }).where(eq(reports.id, next)).returning())[0] ?? null;
  }
  /** Returns false if the report now belongs to another worker. */
  async renew(id: string, lease: string): Promise<boolean> {
    return (await this.db.update(reports).set({ leaseUntil: this.until() }).where(this.mine(id, lease)).returning({ id: reports.id })).length > 0;
  }
  /** Puts a report back into the queue, because this copy is leaving. That was no crash, so the start doesn't count. */
  async release(id: string, lease: string): Promise<boolean> {
    return (await this.db.update(reports).set({ status: "queued", lease: null, leaseUntil: null, starts: sql`${reports.starts} - 1` }).where(this.mine(id, lease)).returning({ id: reports.id })).length > 0;
  }
  /** Begins with a version of the workflow. An old answer was about the text of the old version, so it no longer counts. */
  async begin(id: string, lease: string, version: string): Promise<Row | null> {
    return (await this.db.update(reports).set({ version, asks: null, askedAt: null, answer: null }).where(this.mine(id, lease)).returning())[0] ?? null;
  }
  /** The steps, for one worker. LangGraph knows nothing about our leases, so we look before it saves something. */
  stepsFor(id: string, lease: string): BaseCheckpointSaver {
    const { steps } = this, check = async () => { if (!(await this.renew(id, lease))) throw new Known("another worker has this report"); };
    return Object.assign(Object.create(steps) as BaseCheckpointSaver, {
      put: async (...given: Parameters<BaseCheckpointSaver["put"]>) => { await check(); return steps.put(...given); },
      putWrites: async (...given: Parameters<BaseCheckpointSaver["putWrites"]>) => { await check(); return steps.putWrites(...given); },
    });
  }
  /** Saves the question and lets go of the report. From now on, no worker has it, and it costs nothing. */
  async wait(id: string, lease: string, question: Omit<Question, "id">): Promise<boolean> {
    const asks = { ...storable(question), id: randomUUID() };
    return (await this.db.update(reports).set({ status: "waiting", asks, askedAt: sql`now()`, answer: null, starts: 0, lease: null, leaseUntil: null }).where(this.mine(id, lease)).returning({ id: reports.id })).length > 0;
  }
  private readonly isOpen = (person: Person, id: string, question: string) => and(eq(reports.id, id), eq(reports.person, person.id), eq(reports.status, "waiting"), sql`${reports.asks} ->> 'id' = ${question} AND ${reports.askedAt} > now() - ${ANSWER_HOURS} * interval '1 hour'`);
  /**
   * Only the person who asked for the report can answer, only once, and not after two days. Then the report goes back into the queue.
   * `question` is the ID of the question that they have read. An old page may still show another text, and a yes to that isn't a yes to this one.
   */
  async answer(person: Person, id: string, question: string, answer: "send" | "refuse"): Promise<boolean> {
    return (await this.db.update(reports).set({ status: "queued", answer, trace: whereWeAre() }).where(this.isOpen(person, id, question)).returning({ id: reports.id })).length > 0;
  }
  /** The person has changed the text. That makes a new question with a new ID, so a yes to the old text no longer counts. */
  async change(person: Person, id: string, question: string, text: string): Promise<boolean> {
    const old = (await this.find(person, id))?.asks;
    if (!old) return false;
    const report = { ...old.report, text, sources: old.report.sources.filter((one) => text.includes(`[${one}]`)), objections: old.report.objections.filter((one) => says(text, one.statement)) };
    const asks = storable({ ...old, id: randomUUID(), report, was: old.was ?? old.report.text });
    return (await this.db.update(reports).set({ asks, askedAt: sql`now()` }).where(this.isOpen(person, id, question)).returning({ id: reports.id })).length > 0;
  }
  /** Nobody has answered. That is never a yes, and the report must not wait for ever. */
  async expire() {
    await this.db.update(reports).set({ status: "queued", answer: "expired" }).where(and(eq(reports.status, "waiting"), sql`${reports.askedAt} <= now() - ${ANSWER_HOURS} * interval '1 hour'`));
  }
  /** Remembers when we first tried to send the mail, and returns how long ago that was. `null` means that another worker has the report. */
  async sendingFor(id: string, lease: string): Promise<number | null> {
    const [row] = await this.db.update(reports).set({ sendingSince: sql`coalesce(${reports.sendingSince}, now())` }).where(this.mine(id, lease)).returning({ ms: sql<number>`(extract(epoch FROM now() - ${reports.sendingSince}) * 1000)::float8` });
    return row?.ms ?? null;
  }
  async finish(id: string, lease: string, report: Report): Promise<boolean> {
    return (await this.db.update(reports).set({ status: "finished", result: storable(report), asks: null, lease: null, leaseUntil: null }).where(this.mine(id, lease)).returning({ id: reports.id })).length > 0;
  }
  /** Adds what a run has used, before somebody else goes on. */
  async spend(id: string, lease: string, tokens: number) {
    await this.db.update(reports).set({ tokens: sql`${reports.tokens} + ${tokens}` }).where(this.mine(id, lease));
  }
  /** A process can die after it has saved a result, and before it has deleted the steps. Call this at every start. */
  async cleanUp() {
    const { rows } = await this.db.execute<{ id: string }>(sql`SELECT id FROM reports WHERE result IS NOT NULL AND id IN (SELECT thread_id FROM steps.checkpoints)`);
    for (const { id } of rows) await this.steps.deleteThread(id);
  }
  /** Finds only this person's own reports. */
  async find(person: Person, id: string): Promise<Row | null> {
    return (await this.db.select().from(reports).where(and(eq(reports.id, id), eq(reports.person, person.id))))[0] ?? null;
  }
  list = (person: Person): Promise<Row[]> => this.db.select().from(reports).where(eq(reports.person, person.id)).orderBy(desc(reports.created)).execute();
}
