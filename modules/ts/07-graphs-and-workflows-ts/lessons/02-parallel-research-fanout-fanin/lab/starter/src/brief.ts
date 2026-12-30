import { fit } from "./budget.ts";
import { readReply, type Point, type Reading } from "./contract.ts";
import type { Document, Person } from "./data.ts";
import type { Envelope } from "./envelope.ts";
import { NoUsableReply } from "./llm/call.ts";
import { VERSION, type AskModel } from "./model.ts";
import { finishedPoints, missingIn } from "./partial.ts";
import type { Library } from "./library.ts";
import { holds, withoutSources, type DailyLimit } from "./rules.ts";

export type Result =
  | { status: "done"; text: string; sources: string[]; missing: string[] | null; notRead: string[]; partial: boolean; dropped: Point[] }
  | { status: "refused"; reason: "daily limit" | "no documents" }
  | { status: "refused"; reason: "too long"; notRead: string[] }
  | { status: "nothing found"; missing: string[] | null; notRead: string[]; dropped: Point[] }
  | { status: "stopped"; reason: "too late" | "cancelled" }
  | { status: "failed"; reason: string };

/** How many documents a brief can use. They are sorted well now, so the best five are enough. */
export const FOR_A_BRIEF = 5;

export type Deps = { library: Library; limit: Pick<DailyLimit, "reserve" | "giveBack">; askModel: AskModel; window: number; today: () => string };

export async function createBrief(deps: Deps, envelope: Envelope, person: Person, question: string): Promise<Result> {
  // Before the model: what code knows for certain
  envelope.enter("context");
  const readable = await envelope.wait(deps.library.search(person, question, FOR_A_BRIEF));
  if (readable.length === 0) return { status: "refused", reason: "no documents" };
  const plan = fit(question, readable, deps.window);
  const notRead = plan.notRead.map((document) => document.title);
  if (plan.read.length === 0) return { status: "refused", reason: "too long", notRead };
  envelope.plannedTokens = plan.tokensIn;
  envelope.textTokens = plan.textTokens;
  envelope.version = VERSION;
  const day = deps.today();
  if (!deps.limit.reserve(person, day)) return { status: "refused", reason: "daily limit" };

  // The model: the only step that has to understand language
  envelope.enter("model");
  let reading: Reading | Rescued | null = null, problem = "the reply broke the contract", rescued: Rescued | null = null;
  try {
    reading = readReply(await envelope.wait(deps.askModel(question, plan.read, envelope.signal, (attempt) => envelope.attempts.push(attempt))));
  } catch (error) {
    problem = error instanceof Error ? error.message : String(error);
    if (error instanceof NoUsableReply) reading = rescued = rescue(error.texts, plan.read);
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
  const points = reading.points.map((point) => ({ ...point, claim: withoutSources(point.claim) }));
  const good = points.filter((point) => holds(point, plan.read)), dropped = points.filter((point) => !holds(point, plan.read));
  const missing = reading.missing;
  if (good.length === 0) return { status: "nothing found", missing, notRead, dropped };
  return {
    status: "done",
    text: good.map((point) => `${point.claim} [${point.document}].`).join(" "),
    sources: [...new Set(good.map((point) => point.document))],
    missing,
    notRead,
    partial: rescued !== null, // the page has to say that something may be missing
    dropped,
  };
}

type Rescued = { points: Point[]; missing: string[] | null };
/** No reply was good as a whole. Take the one with the most points that we can trust, if there are any. */
function rescue(texts: string[], documents: Document[]): Rescued | null {
  const all = texts.map((text) => ({ points: finishedPoints(text, documents), missing: missingIn(text) }));
  const best = all.sort((a, b) => b.points.length - a.points.length)[0];
  return best && best.points.length > 0 ? best : null;
}
