import { DatabaseSync } from "node:sqlite";
import type { Person } from "./data.ts";
import type { Task } from "./tools/registry.ts";

/** What a model prepared. `asked` is when we first asked the tracker to create it, and `created` is the ID of the real task. */
export type Draft = Task & { asked: number | null; created: string | null };

/** Keeps the drafts of every person in a file, so that every copy of the app sees the same ones. PostgreSQL takes over in module 6. */
export class Drafts {
  private readonly db: DatabaseSync;
  constructor(file = ":memory:") {
    this.db = new DatabaseSync(file, { timeout: 1_000 }); // waits if another copy is writing
    this.db.exec(`CREATE TABLE IF NOT EXISTS drafts (
      id TEXT PRIMARY KEY, person TEXT NOT NULL, title TEXT NOT NULL, document TEXT NOT NULL, quote TEXT NOT NULL, asked INTEGER, created TEXT
    ) STRICT`);
  }
  save(person: Person, tasks: Task[]) {
    const insert = this.db.prepare("INSERT INTO drafts (id, person, title, document, quote) VALUES (?, ?, ?, ?, ?)");
    for (const { id, title, document, quote } of tasks) insert.run(id, person.id, title, document, quote);
  }
  /** Finds only this person's own drafts. */
  find(person: Person, id: string): Draft | null {
    return (this.db.prepare("SELECT id, title, document, quote, asked, created FROM drafts WHERE id = ? AND person = ?").get(id, person.id) as Draft | undefined) ?? null;
  }
  list(person: Person): Draft[] {
    return this.db.prepare("SELECT id, title, document, quote, asked, created FROM drafts WHERE person = ? ORDER BY rowid").all(person.id) as Draft[];
  }
  /** Two copies can do this at the same time. The first time counts. */
  markAsked = (id: string, now: number) => void this.db.prepare("UPDATE drafts SET asked = coalesce(asked, ?) WHERE id = ?").run(now, id);
  markCreated = (id: string, task: string) => void this.db.prepare("UPDATE drafts SET created = ? WHERE id = ?").run(task, id);
}
