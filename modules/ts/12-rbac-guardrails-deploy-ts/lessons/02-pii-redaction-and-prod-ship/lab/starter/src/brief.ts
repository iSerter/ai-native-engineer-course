import { trace } from "@opentelemetry/api";
import { fit } from "./budget.ts";
import { keyOf, type Cache } from "./cache.ts";
import { readReply, type Point, type Reading } from "./contract.ts";
import type { Document, Person } from "./data.ts";
import type { Envelope, Stopped } from "./envelope.ts";
import { reasonOf } from "./errors.ts";
import { NoUsableReply } from "./llm/call.ts";
import { reserveIn, usedIn, type Limit } from "./limit.ts";
import { CURRENT, MAX_OUTPUT, type AskModel, type PromptOf } from "./model.ts";
import { finishedPoints, missingIn } from "./partial.ts";
import type { Library } from "./library.ts";
import { N } from "./telemetry/names.ts";
import { traced } from "./telemetry/spans.ts";
import { unknownNumbers } from "./proof.ts";
import { holds, withoutSources } from "./rules.ts";
import { within } from "./within.ts";

/** One sentence of a brief. It stays together with the quote that it is made from. */
export type Sentence = Point & {
  /** Its number, which stays the same when other sentences disappear. */
  n: number;
  /** Numbers that are in the sentence and nowhere in the document. */
  unknown: string[];
  /** What Atlas wrote, if a person has changed the sentence. */
  was: string | null;
};

export type Result =
  | { status: "done"; text: string; points: Sentence[]; sources: string[]; missing: string[] | null; notRead: string[]; partial: boolean; dropped: Point[] }
  | { status: "refused"; reason: "daily limit" | "no documents" }
  | { status: "refused"; reason: "too long"; notRead: string[] }
  | { status: "nothing found"; missing: string[] | null; notRead: string[]; dropped: Point[] }
  | { status: "stopped"; reason: Stopped }
  | { status: "failed"; reason: string };

/** What the page shows while we work. It is always the whole state, never only the news, so the page can forget the last one. */
export type Running = {
  status: "running";
  step: "search" | "write";
  /** The titles of the documents that the model reads. */
  documents: string[];
  /** Only points that code has checked. They can still disappear, if this reply turns out to be bad as a whole. */
  text: string;
  /** 2 if the first try didn't work: the reply wasn't good enough, or none came. */
  attempt: number;
};

/** How many documents a brief can use. They are sorted well now, so the best five are enough. */
export const FOR_A_BRIEF = 5;

export type Deps = { library: Library; limit: Limit; /** Without one, every question goes to the model. */ cache?: Cache; /** Which prompt this person gets. Without it, everybody gets the current one. */ promptOf?: PromptOf; askModel: AskModel; window: number; today: () => string };

export const createBrief = (deps: Deps, envelope: Envelope, person: Person, question: string, tell?: (now: Running) => void): Promise<Result> =>
  traced("invoke_workflow brief", { [N.operation]: "invoke_workflow", [N.workflow]: "brief", [N.person]: person.id }, async (span) => {
    const result = await write(deps, envelope, person, question, tell);
    span.setAttribute(N.outcome, result.status);
    return result;
  });

async function write(deps: Deps, envelope: Envelope, person: Person, question: string, tell?: (now: Running) => void): Promise<Result> {
  // Before the model: what code knows for certain
  envelope.enter("context");
  let now: Running = { status: "running", step: "search", documents: [], text: "", attempt: 1 };
  tell?.(now);
  const readable = await traced("retrieval", { [N.operation]: "retrieval", [N.topK]: FOR_A_BRIEF }, () => envelope.wait(deps.library.search(person, question, FOR_A_BRIEF)));
  if (readable.length === 0) return { status: "refused", reason: "no documents" };
  const plan = fit(question, readable, deps.window);
  const notRead = plan.notRead.map((document) => document.title);
  if (plan.read.length === 0) return { status: "refused", reason: "too long", notRead };
  envelope.plannedTokens = plan.tokensIn;
  envelope.textTokens = plan.textTokens;
  const prompt = (await envelope.wait(deps.promptOf?.(person) ?? Promise.resolve(CURRENT)));
  envelope.version = prompt.version; // so the record says who had which one
  const day = deps.today();
  // Has the team asked exactly this today, and nothing has changed? Then it costs nothing. If the cache is broken, we just ask the model.
  const { cache } = deps, key = cache ? keyOf(day, person, question, plan.read, cache.models, prompt.version) : "", known = await envelope.wait(cache?.find(key).catch(() => null) ?? Promise.resolve(null));
  if (known) {
    trace.getActiveSpan()?.setAttribute(N.cached, true);
    envelope.enter("validation");
    return resultOf(known, plan.read, notRead, false);
  }
  const size = plan.tokensIn + MAX_OUTPUT;
  if (!(await reserveIn(envelope, deps.limit, person, day, size))) return { status: "refused", reason: "daily limit" };

  // The model: the only step that has to understand language
  envelope.enter("model");
  tell?.(now = { ...now, step: "write", documents: plan.read.map((document) => document.title) });
  const onText = tell && ((reply: string, attempt: number) => {
    const text = textOf(finishedPoints(reply, plan.read));
    if (!envelope.stopped && (text !== now.text || attempt !== now.attempt)) tell(now = { ...now, text, attempt });
  });
  let reading: Reading | Rescued | null = null, problem = "the reply broke the contract", rescued: Rescued | null = null;
  const asking = deps.askModel(question, plan.read, envelope.signal, (attempt) => envelope.attempts.push(attempt), onText, prompt);
  try {
    reading = readReply(await envelope.wait(asking));
  } catch (error) {
    problem = reasonOf(error);
    if (error instanceof NoUsableReply) reading = rescued = rescue(error.texts, plan.read);
  }
  // Too late or failed is our fault, so it doesn't count. If the person left, the model has worked for them, so it does.
  const ourFault = envelope.stopped === "too late" || (!reading && !envelope.stopped);
  if (envelope.stopped === "cancelled") await within(200, asking).catch(() => {}); // the last call has to tell us first how it ended
  envelope.counted = ourFault ? 0 : usedIn(envelope.attempts, size);
  await deps.limit.settle(person, day, size, envelope.counted).catch(() => {}); // if this fails, the reserved number stays
  if (envelope.stopped) return { status: "stopped", reason: envelope.stopped };
  if (!reading) {
    return { status: "failed", reason: problem };
  }

  // After the model: every quote has to be real, and only code writes the sources
  envelope.enter("validation");
  const result = resultOf(reading, plan.read, notRead, rescued !== null);
  if (!rescued && result.status !== "failed" && "dropped" in result && result.dropped.length === 0) await cache?.save(key, day, reading as Reading).catch(() => {});
  return result;
}

function resultOf(reading: Reading | Rescued, read: Document[], notRead: string[], partial: boolean): Result {
  const points = reading.points.map((point) => ({ ...point, claim: withoutSources(point.claim) }));
  const good = points.filter((point) => holds(point, read)), dropped = points.filter((point) => !holds(point, read));
  const missing = reading.missing;
  if (good.length === 0) return { status: "nothing found", missing, notRead, dropped };
  return {
    status: "done",
    text: textOf(good),
    points: good.map((point, n) => ({ ...point, n, unknown: unknownNumbers(point.claim, read.find((one) => one.id === point.document)!), was: null })),
    sources: [...new Set(good.map((point) => point.document))],
    missing,
    notRead,
    partial, // the page has to say that something may be missing
    dropped,
  };
}

export const textOf = (points: Pick<Point, "claim" | "document">[]) => points.map((point) => `${withoutSources(point.claim)} [${point.document}].`).join(" ");

type Rescued = { points: Point[]; missing: string[] | null };
/** No reply was good as a whole. Take the one with the most points that we can trust, if there are any. */
function rescue(texts: string[], documents: Document[]): Rescued | null {
  const all = texts.map((text) => ({ points: finishedPoints(text, documents), missing: missingIn(text) }));
  const best = all.sort((a, b) => b.points.length - a.points.length)[0];
  return best && best.points.length > 0 ? best : null;
}
