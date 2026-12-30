import { END, ReducedValue, Send, START, StateGraph, StateSchema } from "@langchain/langgraph";
import * as z from "zod";
import { createBrief, type Deps } from "./brief.ts";
import type { Document, Person } from "./data.ts";
import { problemsInDraft, type Objection } from "./draft.ts";
import type { Envelope } from "./envelope.ts";
import { reasonOf } from "./errors.ts";
import type { Attempt } from "./llm/types.ts";
import { VERSION } from "./model.ts";
import { REPORT_VERSION } from "./report-models.ts";

/** The slowest part decides when the writer can begin. So no part gets longer than this. */
export const PART_MS = 10_000;
/** Good drafts need one or two rounds. After three, we take the best one that we have. */
export const MAX_ROUNDS = 3;

export type Job = { question: string; documents: Document[] };
type Listen = (attempt: Attempt) => void;
/** Splits a request into questions that can be looked up on their own. */
export type Plan = (request: string, signal: AbortSignal, report: Listen) => Promise<string[]>;
/** Writes a draft. From the second round on, it gets its last draft and what is wrong with it. */
export type Write = (job: Job, last: { draft: string; problems: string[] } | null, signal: AbortSignal, report: Listen) => Promise<string>;
/** Finds the statements that say more than the documents. */
export type Criticize = (job: Job, draft: string, signal: AbortSignal, report: Listen) => Promise<Objection[]>;

/** What came out of one part. "Nothing found" means that we have read all search results, and "failed" that we don't know. A manager has to know which one it was. */
export type Finding = ({ status: "found"; text: string; documents: Document[]; partial: boolean } | { status: "nothing found" } | { status: "failed" }) & { notRead: string[] };
type Findings = { [part: string]: Finding };
export type Research = (part: string) => Promise<Finding>;

/** A draft that the critic has read. */
type Checked = { draft: string; objections: Objection[] };
const better = (old: Checked | null, now: Checked | null) => (old && now && old.objections.length <= now.objections.length ? old : (now ?? old));

/** Everything that the steps share. Each step returns only the fields that it changes. */
const State = new StateSchema({
  request: z.string(),
  parts: z.array(z.string()).default(() => []),
  /** False if the planner failed, and the whole request is the only part. */
  planned: z.boolean().default(true),
  // TODO 1: soon, several parts write here at the same time, and LangGraph doesn't know yet how to put them together.
  // Give this field a reducer, as `best` has one below. Each part has its own name, so nothing can get lost.
  findings: z.custom<Findings>().default(() => ({})),
  // What the writer and the critic get
  question: z.string().default(""),
  documents: z.array(z.custom<Document>()).default(() => []),
  round: z.number().default(0),
  draft: z.string().default(""),
  problems: z.array(z.string()).default(() => []),
  // The last draft isn't always the best one. So this field has its own rule for a new value.
  best: new ReducedValue(z.custom<Checked | null>().default(null), { reducer: better }),
});
/** The input of one part. It sees nothing of the others. */
const Part = new StateSchema({ part: z.string() });
type State = typeof State.State;

/** Another round, if there is something to repair and a round is left. */
const again = (state: State) => (state.problems.length > 0 && state.round < MAX_ROUNDS ? "write" : END);

const foundIn = (state: Pick<State, "parts" | "findings">) => state.parts.flatMap((part) => { const finding = state.findings[part]; return finding?.status === "found" ? [{ part, ...finding }] : []; });

/** The workflow: plan, look up all parts at the same time, and gather. Then write, check with code, and ask the critic. */
export function workflow({ plan, research, write, criticize }: { plan: Plan; research: Research; write: Write; criticize: Criticize }, envelope: Envelope) {
  const listen: Listen = (attempt) => envelope.attempts.push(attempt);
  return new StateGraph(State)
    .addNode("plan", async ({ request }) => {
      const parts = await envelope.wait(plan(request, envelope.signal, listen)).catch(() => []);
      return parts.length > 0 ? { parts: [...new Set(parts)] } : { parts: [request], planned: false };
    })
    // TODO 1: this looks up one part after the other. Make it a step for a single part instead, with `{ input: Part }` as the third argument
    // of addNode. It gets `{ part }`, and returns `findings` with only this part in it. Then start it once for each part, see below.
    .addNode("research", async (state) => {
      const findings: Findings = {};
      for (const part of state.parts) findings[part] = await research(part);
      return { findings };
    })
    .addNode("gather", (state) => {
      const found = foundIn(state), documents = new Map(found.flatMap((one) => one.documents).map((one) => [one.id, one])); // two parts can find the same one
      // TODO 3: the writer can't know that a part failed, or that the planner forgot one. It gets the whole request, and says that there
      // is nothing about it. Ask only for the parts in `found`, with a space between them.
      return { question: state.request, documents: [...documents.values()] };
    })
    .addNode("write", async (state) => {
      const last = state.round === 0 ? null : { draft: state.draft, problems: state.problems };
      return { round: state.round + 1, draft: await envelope.wait(write(state, last, envelope.signal, listen)) };
    })
    .addNode("check", (state) => {
      const problems = problemsInDraft(state.draft, state.documents);
      if (problems.length > 0) envelope.rounds.push(`check: ${problems.length}`);
      return { problems };
    })
    .addNode("criticize", async (state) => {
      const objections = await envelope.wait(criticize(state, state.draft, envelope.signal, listen));
      envelope.rounds.push(objections.length === 0 ? "ok" : `critic: ${objections.length}`);
      return { best: { draft: state.draft, objections }, problems: objections.map(({ statement, why }) => `"${statement}" says more than the documents: ${why}`) };
    })
    .addEdge(START, "plan")
    // TODO 1: use addConditionalEdges here. Its function can return a list of `new Send("research", { part })`, and all of them run at the same time.
    .addEdge("plan", "research")
    .addEdge("research", "gather") // waits until every part has an answer
    .addConditionalEdges("gather", (state) => (state.documents.length > 0 ? "write" : END), ["write", END])
    .addEdge("write", "check")
    .addConditionalEdges("check", (state) => (state.problems.length === 0 ? "criticize" : again(state)), ["criticize", "write", END])
    .addConditionalEdges("criticize", again, ["write", END])
    .compile();
}

/** The report already counts as one brief, so its parts don't count again. */
const COUNTED: Deps["limit"] = { reserve: () => true, giveBack: () => {} };

/**
 * Looks up one part.
 * TODO 2: one part must not take the others with it. When it throws, all of them are lost, and when it hangs, all of them wait.
 * - `envelope.branch(partMs)` gives this part its own deadline and its own clock. Use it for everything in here.
 * - Whatever goes wrong, return `{ status: "failed", notRead: [] }`. At the end, always call `own.end(finding.status)`.
 */
export async function lookUp(deps: Deps, envelope: Envelope, person: Person, part: string, partMs = PART_MS): Promise<Finding> {
  let finding: Finding = { status: "failed", notRead: [] };
  const brief = await createBrief({ ...deps, limit: COUNTED }, envelope, person, part);
  const notRead = "notRead" in brief ? brief.notRead : [];
  if (brief.status === "done") {
    const documents = await envelope.wait(Promise.all(brief.sources.map((id) => deps.library.find(person, id))));
    finding = { status: "found", text: brief.text, documents: documents.filter((one) => one !== null), partial: brief.partial, notRead };
  } else {
    const nothing = brief.status === "nothing found" || (brief.status === "refused" && brief.reason === "no documents");
    finding = { status: nothing && notRead.length === 0 ? "nothing found" : "failed", notRead }; // the answer can be in what we haven't read
  }
  return finding;
}

export type Report =
  | { status: "done"; text: string; sources: string[]; objections: Objection[]; notRead: string[]; isBrief: boolean; parts: { question: string; status: Finding["status"] }[] }
  | { status: "refused"; reason: "daily limit" }
  | { status: "refused"; reason: "too long"; notRead: string[] }
  | { status: "stopped"; reason: "too late" | "cancelled" }
  | { status: "nothing found" }
  | { status: "failed" };
const GAPS = { "nothing found": "We found nothing about this", failed: "We could not look this up" };

export async function createReport(deps: Deps & { plan: Plan; write: Write; criticize: Criticize }, envelope: Envelope, person: Person, request: string): Promise<Report> {
  const day = deps.today();
  if (!deps.limit.reserve(person, day)) return { status: "refused", reason: "daily limit" };
  envelope.version = `${VERSION} ${REPORT_VERSION}`;
  envelope.enter("model");
  let state: Pick<State, "parts" | "planned" | "findings" | "best"> = { parts: [], planned: true, findings: {}, best: null };
  try {
    const graph = workflow({ ...deps, research: (part) => lookUp(deps, envelope, person, part) }, envelope);
    // invoke() would return only the end. If a step fails, all steps before it would be lost.
    for await (const now of await graph.stream({ request }, { streamMode: "values" })) state = now;
  } catch (error) {
    envelope.rounds.push(`stopped: ${reasonOf(error)}`); // too late, or no provider could answer. What we have is still good.
  }
  envelope.enter("validation");
  const { best } = state, found = foundIn(state), parts = state.parts.map((question) => ({ question, status: state.findings[question]?.status ?? "failed" }));
  const notRead = [...new Set(Object.values(state.findings).flatMap((one) => one.notRead))];
  if (found.length === 0) {
    if (parts.length > 0 && parts.every((one) => one.status === "nothing found")) return { status: "nothing found" };
    if (envelope.stopped !== "cancelled") deps.limit.giveBack(person, day);
    if (envelope.stopped) return { status: "stopped", reason: envelope.stopped };
    return notRead.length > 0 ? { status: "refused", reason: "too long", notRead } : { status: "failed" };
  }
  // A draft that nobody has checked never goes out. The briefs can say too much as well, and no critic has read them. So `isBrief` tells the page.
  const text = best ? best.draft : found.map((one) => one.text).join(" ");
  // TODO 3: only code knows what is missing, so code has to say it. Make one line for each part that wasn't found: its text from GAPS, a colon,
  // and the question. They become part of the text, so that nobody can forget them.
  const gaps: string[] = [];
  if (!state.planned) gaps.push("We could not split the request into its topics, so one may be missing.");
  for (const one of found) if (one.partial) gaps.push(`This may be incomplete: ${one.part}`);
  if (notRead.length > 0) gaps.push(`Too long to read: ${notRead.join(", ")}`);
  const sources = [...new Set(found.flatMap((one) => one.documents.map((document) => document.id)))].filter((id) => text.includes(`[${id}]`));
  return { status: "done", text: [text, ...gaps].join("\n\n"), sources, objections: best?.objections ?? [], notRead, isBrief: !best, parts };
}
