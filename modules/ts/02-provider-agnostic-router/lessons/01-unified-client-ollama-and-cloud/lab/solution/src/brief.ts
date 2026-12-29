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
  envelope.enter("context");
  const readable = readableBy(person, deps.documents);
  if (readable.length === 0) return { status: "refused", reason: "no documents" };
  const day = deps.today();
  if (!deps.limit.reserve(person, day)) return { status: "refused", reason: "daily limit" };

  // The model: the only step that has to understand language
  envelope.enter("model");
  let reading: Reading | null = null, problem = "the reply had the wrong shape";
  try {
    reading = readReply(await envelope.wait(deps.askModel(question, readable, envelope.signal, (attempt) => envelope.attempts.push(attempt))));
  } catch (error) {
    problem = error instanceof Error ? error.message : String(error);
  }
  // Too late or failed is our fault, so it doesn't count. If the person left, the model has worked for them, so it does.
  const ourFault = envelope.stopped === "too late" || (!reading && !envelope.stopped);
  if (ourFault) deps.limit.giveBack(person, day);
  if (envelope.stopped) return { status: "stopped", reason: envelope.stopped };
  if (!reading) {
    return { status: "failed", reason: problem };
  }

  // After the model: every quote has to be real, and only code writes the sources
  envelope.enter("validation");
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
