import type { BaseCheckpointSaver } from "@langchain/langgraph";
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import type { Person } from "./data.ts";
import type { Database } from "./db/open.ts";
import { reports } from "./db/schema.ts";
import type { Report } from "./report.ts";

export type Row = typeof reports.$inferSelect;

/** Which reports there are, and the saved steps of those that aren't finished. */
export class Reports {
  /** LangGraph writes the state of a report here after every step. Its `thread_id` is the ID of the report. */
  readonly steps: BaseCheckpointSaver;
  private readonly db: Database;
  constructor(db: Database, steps: BaseCheckpointSaver) {
    this.db = db;
    this.steps = steps;
  }
  /** Call this before the first model call. A report that isn't here is lost when the process dies. */
  async open(id: string, person: Person, request: string): Promise<Row> {
    return (await this.db.insert(reports).values({ id, person: person.id, request, created: Date.now() }).returning())[0]!;
  }
  async countStart(id: string, version: string) {
    await this.db.update(reports).set({ version, starts: sql`${reports.starts} + 1` }).where(eq(reports.id, id));
  }
  async finish(id: string, report: Report) {
    // PostgreSQL refuses a zero character and half an emoji in JSON. A model can write both, and it must not cost us the report.
    const result: Report = JSON.parse(JSON.stringify(report), (_, value) => (typeof value === "string" ? value.toWellFormed().replaceAll("\0", "") : value));
    await this.db.update(reports).set({ result }).where(eq(reports.id, id));
  }
  /** The ones that began the fewest times come first. So a report that kills the process can't stop the others for long. */
  unfinished = (): Promise<Row[]> => this.db.select().from(reports).where(isNull(reports.result)).orderBy(asc(reports.starts), asc(reports.created)).execute();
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
