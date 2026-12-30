import { and, desc, eq } from "drizzle-orm";
import { textOf, type Result, type Sentence } from "./brief.ts";
import type { Person } from "./data.ts";
import type { Database } from "./db/open.ts";
import { briefs, briefVersions } from "./db/schema.ts";
import type { Library } from "./library.ts";
import { unknownNumbers } from "./proof.ts";
import { storable } from "./reports.ts";
import { withoutSources } from "./rules.ts";

type Done = Extract<Result, { status: "done" }>;
export type SavedResult = Omit<Done, "text" | "points" | "sources" | "dropped">; // the rest is in the versions
/** A finished brief as the page gets it. Whoever wants to change it says which version they see. */
export type Brief = SavedResult & { id: string; question: string; text: string; points: Sentence[]; sources: string[]; version: number; canUndo: boolean };

export class Briefs {
  private readonly db: Database;
  constructor(db: Database) {
    this.db = db;
  }

  async save(person: Person, id: string, question: string, { text, points, sources, dropped, ...result }: Done) {
    await this.db.transaction(async (db) => {
      await db.insert(briefs).values(storable({ id, person: person.id, question, result }));
      await db.insert(briefVersions).values(storable({ brief: id, version: 1, points }));
    });
  }

  /** The newest version of this person's own brief. */
  async find(person: Person, id: string): Promise<Brief | null> {
    const [row] = await this.db.select().from(briefs).innerJoin(briefVersions, eq(briefVersions.brief, briefs.id)).where(and(eq(briefs.id, id), eq(briefs.person, person.id))).orderBy(desc(briefVersions.version)).limit(1);
    if (!row) return null;
    const { points, version, before } = row.brief_versions;
    return { ...row.briefs.result, id, question: row.briefs.question, text: textOf(points), points, sources: [...new Set(points.map((one) => one.document))], version, canUndo: before !== null };
  }

  /** Adds the version after the one that the person has seen. If somebody was quicker, that number is taken, and nothing happens. */
  async add(id: string, seen: number, points: Sentence[], before: number | null = seen): Promise<boolean> {
    // TODO 3: this writes over the old points, so nobody can take a change back. And if two windows are open, one of them deletes the other's change.
    // - Insert a new row instead: { brief: id, version: seen + 1, points, before }. Send it through storable().
    // - The table allows each version only once. With `.onConflictDoNothing().returning()`, you get the new row, or an empty list if somebody was quicker.
    // - Return true only if there is a new row.
    await this.db.update(briefVersions).set({ points: storable(points) }).where(eq(briefVersions.brief, id));
    return true;
  }

  /** Taking a change back adds a version too, with the points from before. So nothing is lost, and no number is used twice. */
  async undo(id: string, seen: number): Promise<boolean> {
    // TODO 3: read all versions of this brief. Find the one with the number `seen`, and the one that its `before` names.
    // Then add() the points of that old one as a new version. Its `before` comes from the old one too, so the next Undo goes one step further back.
    return false;
  }
}

export type Change = { version: number; undo: true } | { version: number; n: number; claim: string | null };
export type Changed = { status: "saved" | "changed elsewhere"; brief: Brief } | { status: "not found" };

/** Changes or removes one sentence, or takes the last change back. The answer always has the newest version, so the page can show it. */
export async function changeBrief(deps: { briefs: Briefs; library: Library }, person: Person, id: string, change: Change): Promise<Changed> {
  const seen = await deps.briefs.find(person, id);
  if (!seen) return { status: "not found" };
  if (seen.version !== change.version) return { status: "changed elsewhere", brief: seen };
  if ("undo" in change && !seen.canUndo) return { status: "saved", brief: seen }; // it is back at the first version already
  if ("n" in change && !seen.points.some((one) => one.n === change.n)) return { status: "not found" };
  const saved = "undo" in change ? await deps.briefs.undo(id, seen.version) : await deps.briefs.add(id, seen.version, await changed(deps.library, person, seen.points, change));
  return { status: saved ? "saved" : "changed elsewhere", brief: (await deps.briefs.find(person, id))! };
}

async function changed(library: Library, person: Person, points: Sentence[], { n, claim }: { n: number; claim: string | null }): Promise<Sentence[]> {
  if (claim === null) return points.filter((one) => one.n !== n);
  return Promise.all(points.map(async (one) => {
    if (one.n !== n) return one;
    const atlas = one.was ?? one.claim, document = await library.find(person, one.document);
    return { ...one, claim, was: claim === atlas ? null : atlas, unknown: document ? unknownNumbers(claim, document) : [] }; // without the document, we can't say anything about a number
  }));
}

/** Checks what the page sends. Only code writes sources, also when a person writes the sentence. */
export function readChange(body: any): Change | null {
  const { version, undo, n, claim } = body ?? {};
  if (!Number.isInteger(version)) return null;
  if (undo === true) return { version, undo };
  if (!Number.isInteger(n)) return null;
  if (claim === null) return { version, n, claim };
  const text = typeof claim === "string" && claim.length <= 300 ? withoutSources(claim) : "";
  return text ? { version, n, claim: text } : null;
}
