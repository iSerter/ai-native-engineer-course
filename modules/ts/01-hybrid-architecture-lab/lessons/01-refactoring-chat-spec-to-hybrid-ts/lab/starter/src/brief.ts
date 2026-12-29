import type { Document, Person } from "./data.ts";
import { readReply, type AskModel, type Point } from "./model.ts";
import type { DailyLimit } from "./rules.ts";

export type Result =
  | { status: "done"; text: string; sources: string[]; missing: string[]; dropped: Point[] }
  | { status: "refused"; reason: "daily limit" | "no documents" }
  | { status: "nothing found"; missing: string[]; dropped: Point[] }
  | { status: "failed"; reason: string };

export type Deps = { documents: Document[]; limit: DailyLimit; askModel: AskModel; today: () => string };

export async function createBrief(deps: Deps, person: Person, question: string): Promise<Result> {
  // TODO 4, before the model: which documents may this person read, and is a brief left for today?
  // TODO 5, the model: ask, and check the shape with readReply. If it fails, give the brief back.
  // TODO 6, after the model:
  //   - remove anything like [D1] from the claims, because only code writes sources
  //   - keep points with a real quote from a readable document, and then at most MAX_POINTS of them
  //   - keep at most MAX_MISSING of the gaps
  //   - write the text: "claim [D1]. claim [D2]."
  return { status: "failed", reason: "not written yet" };
}
