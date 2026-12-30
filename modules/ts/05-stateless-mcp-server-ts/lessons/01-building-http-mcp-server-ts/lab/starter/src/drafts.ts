import { DatabaseSync } from "node:sqlite";
import type { Person } from "./data.ts";
import type { Task } from "./tools/registry.ts";

/** What a model prepared. `asked` is when we first asked the tracker to create it, and `created` is the ID of the real task. */
export type Draft = Task & { asked: number | null; created: string | null };

/**
 * TODO 3: this keeps the drafts in the memory of one copy, so another copy doesn't know them, and a restart loses them.
 * Keep them in the table instead. `this.db.prepare(sql).run(...values)` writes, `.get(...values)` returns one row, `.all(...values)` returns all.
 * - Put every value in with `?`, never into the text of the SQL.
 * - `find` and `list` return only drafts of this person. `list` returns them in the order in which they came (ORDER BY rowid).
 * - `find` returns null if there is none (`get` gives undefined).
 * - Two copies can call `markAsked` at the same time. The first time counts: coalesce(asked, ?).
 */
export class Drafts {
  private readonly db: DatabaseSync;
  private readonly drafts = new Map<string, Draft & { person: string }>();
  constructor(file = ":memory:") {
    this.db = new DatabaseSync(file, { timeout: 1_000 }); // waits if another copy is writing
    this.db.exec(`CREATE TABLE IF NOT EXISTS drafts (
      id TEXT PRIMARY KEY, person TEXT NOT NULL, title TEXT NOT NULL, document TEXT NOT NULL, quote TEXT NOT NULL, asked INTEGER, created TEXT
    ) STRICT`);
  }
  save(person: Person, tasks: Task[]) {
    for (const task of tasks) this.drafts.set(task.id, { ...task, person: person.id, asked: null, created: null });
  }
  /** Finds only this person's own drafts. */
  find(person: Person, id: string): Draft | null {
    const draft = this.drafts.get(id);
    return draft?.person === person.id ? draft : null;
  }
  list(person: Person): Draft[] {
    return [...this.drafts.values()].filter((one) => one.person === person.id);
  }
  markAsked(id: string, now: number) {
    this.drafts.get(id)!.asked ??= now;
  }
  markCreated(id: string, task: string) {
    this.drafts.get(id)!.created = task;
  }
}
