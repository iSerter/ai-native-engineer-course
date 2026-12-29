import type { Document, Person } from "./data.ts";
import type { Envelope } from "./envelope.ts";
import { readReply, type AskModel, type Point, type Reading } from "./model.ts";
import { MAX_MISSING, MAX_POINTS, quoteIn, readableBy, type DailyLimit } from "./rules.ts";

export type Result =
  | { status: "done"; text: string; sources: string[]; missing: string[]; dropped: Point[] }
  | { status: "refused"; reason: "daily limit" | "no documents" }
  | { status: "nothing found"; missing: string[]; dropped: Point[] }
  | { status: "stopped"; reason: "too late" | "cancelled" }
  | { status: "failed"; reason: string };

export type Deps = { documents: Document[]; limit: DailyLimit; askModel: AskModel; today: () => string };

export async function createBrief(deps: Deps, envelope: Envelope, person: Person, question: string): Promise<Result> {
  // Before the model: what code knows for certain
  // TODO 4: tell the envelope which stage begins: "context" here, then "model" and "validation" below
  const readable = readableBy(person, deps.documents);
  if (readable.length === 0) return { status: "refused", reason: "no documents" };
  const day = deps.today();
  if (!deps.limit.reserve(person, day)) return { status: "refused", reason: "daily limit" };

  // The model: the only step that has to understand language
  // TODO 5: give the model the envelope's signal, and wait through the envelope
  let reading: Reading | null = null, problem = "the reply had the wrong shape";
  try {
    reading = readReply(await deps.askModel(question, readable, new AbortController().signal));
  } catch (error) {
    problem = error instanceof Error ? error.message : String(error);
  }
  // TODO 6: if the envelope was stopped, return { status: "stopped", reason }. "Too late" doesn't count as a brief, "cancelled" does.
  if (!reading) {
    deps.limit.giveBack(person, day);
    return { status: "failed", reason: problem };
  }

  // After the model: every quote has to be real, and only code writes the sources
  const holds = (point: Point) => point.claim !== "" && readable.some((document) => document.id === point.document && quoteIn(point.quote, document.text));
  const points = reading.points.map((point) => ({ ...point, claim: withoutSources(point.claim) }));
  const good = points.filter(holds).slice(0, MAX_POINTS), dropped = points.filter((point) => !holds(point));
  const missing = reading.missing.slice(0, MAX_MISSING);
  if (good.length === 0) return { status: "nothing found", missing, dropped };
  return {
    status: "done",
    text: good.map((point) => `${point.claim} [${point.document}].`).join(" "),
    sources: [...new Set(good.map((point) => point.document))],
    missing,
    dropped,
  };
}

const withoutSources = (claim: string) => claim.replace(/\s*\[[^\]]*\]/g, "").trim().replace(/[.\s]+$/, "");
