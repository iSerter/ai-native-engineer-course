import type { Person } from "./data.ts";
import type { Task } from "./tools/registry.ts";

/** What a model prepared. `asked` is when we first asked the tracker to create it, and `created` is the ID of the real task. */
export type Draft = Task & { asked?: number; created?: string };

/** Keeps the drafts of every person. Stands in for a table until module 8. */
export class Drafts {
  private readonly drafts = new Map<string, Draft>();
  save(person: Person, tasks: Task[]) {
    for (const task of tasks) this.drafts.set(`${person.id} ${task.id}`, { ...task });
  }
  /** Finds only this person's own drafts. */
  find = (person: Person, id: string): Draft | null => this.drafts.get(`${person.id} ${id}`) ?? null;
}
