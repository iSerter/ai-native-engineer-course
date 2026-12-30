import { and, asc, eq, getTableColumns, sql } from "drizzle-orm";
import type { Person } from "./data.ts";
import type { Database } from "./db/open.ts";
import { drafts } from "./db/schema.ts";
import type { Task } from "./tools/registry.ts";

/** What a model prepared. `asked` is when we first asked the tracker to create it, and `created` is the ID of the real task. */
export type Draft = Task & { asked: number | null; created: string | null };

const { row, person: owner, ...columns } = getTableColumns(drafts);

/** Keeps the drafts of every person in the database, so that every copy of the app sees the same ones. */
export class Drafts {
  private readonly db: Database;
  constructor(db: Database) {
    this.db = db;
  }
  async save(person: Person, tasks: Task[]) {
    if (tasks.length) await this.db.insert(drafts).values(tasks.map(({ id, title, document, quote }) => ({ id, person: person.id, title, document, quote })));
  }
  /** Finds only this person's own drafts. */
  async find(person: Person, id: string): Promise<Draft | null> {
    return (await this.db.select(columns).from(drafts).where(and(eq(drafts.id, id), eq(owner, person.id))))[0] ?? null;
  }
  list = (person: Person): Promise<Draft[]> => this.db.select(columns).from(drafts).where(eq(owner, person.id)).orderBy(asc(row)).execute();
  /** Two copies can do this at the same time. The first time counts. */
  async markAsked(id: string, now: number) {
    await this.db.update(drafts).set({ asked: sql`coalesce(${drafts.asked}, ${now})` }).where(eq(drafts.id, id));
  }
  async markCreated(id: string, task: string) {
    await this.db.update(drafts).set({ created: task }).where(eq(drafts.id, id));
  }
}
