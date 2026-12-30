import { type BaseCheckpointSaver, END, ReducedValue, Send, START, StateGraph, StateSchema } from "@langchain/langgraph";
import * as z from "zod";
import { createBrief, type Deps } from "./brief.ts";
import { people, type Document, type Person } from "./data.ts";
import { problemsInDraft, type Objection } from "./draft.ts";
import { Envelope, type RequestRecord } from "./envelope.ts";
import { reasonOf } from "./errors.ts";
import type { Attempt } from "./llm/types.ts";
import { VERSION } from "./model.ts";
import { REPORT_VERSION } from "./report-models.ts";
import type { Reports, Row } from "./reports.ts";

/** The slowest part decides when the writer can begin. So no part gets longer than this. */
export const PART_MS = 10_000;
/** Good drafts need one or two rounds. After three, we take the best one that we have. */
export const MAX_ROUNDS = 3;

/** A report that has begun this often and never came to an end probably kills the process itself. */
export const MAX_STARTS = 3;
/** Count this up when you change the steps or the state below. Then an unfinished report begins again, and doesn't continue with a state that no longer fits. */
const WORKFLOW = 1;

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
  // Several parts write here at the same time. Each has its own name, so it doesn't matter who is first, or if one writes twice.
  findings: new ReducedValue(z.custom<Findings>().default(() => ({})), { reducer: (old, now) => ({ ...old, ...now }) }),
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
export function workflow({ plan, research, write, criticize }: { plan: Plan; research: Research; write: Write; criticize: Criticize }, envelope: Envelope, steps: BaseCheckpointSaver) {
  const listen: Listen = (attempt) => envelope.attempts.push(attempt);
  return new StateGraph(State)
    .addNode("plan", async ({ request }) => {
      const parts = await envelope.wait(plan(request, envelope.signal, listen)).catch(() => []);
      return parts.length > 0 ? { parts: [...new Set(parts)] } : { parts: [request], planned: false };
    })
    .addNode("research", async ({ part }) => ({ findings: { [part]: await research(part) } }), { input: Part })
    .addNode("gather", (state) => {
      const found = foundIn(state), documents = new Map(found.flatMap((one) => one.documents).map((one) => [one.id, one])); // two parts can find the same one
      // Ask the writer only for what we have, and never for the request itself. It can't know that a part failed, or that the planner
      // forgot one, and would say that there is nothing about it.
      return { question: found.map((one) => one.part).join(" "), documents: [...documents.values()] };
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
    .addConditionalEdges("plan", (state) => state.parts.map((part) => new Send("research", { part })), ["research"])
    .addEdge("research", "gather") // waits until every part has an answer
    .addConditionalEdges("gather", (state) => (state.documents.length > 0 ? "write" : END), ["write", END])
    .addEdge("write", "check")
    .addConditionalEdges("check", (state) => (state.problems.length === 0 ? "criticize" : again(state)), ["criticize", "write", END])
    .addConditionalEdges("criticize", again, ["write", END])
    // TODO 1: give compile() our `steps` as its `checkpointer`. Then LangGraph saves the state after every step.
    .compile();
}

/** The report already counts as one brief, so its parts don't count again. */
const COUNTED: Deps["limit"] = { reserve: () => true, giveBack: () => {} };

/** Looks up one part. It always answers, and always in time, so that one part can't take the others with it. */
export async function lookUp(deps: Deps, envelope: Envelope, person: Person, part: string, partMs = PART_MS): Promise<Finding> {
  const own = envelope.branch(partMs);
  let finding: Finding = { status: "failed", notRead: [] };
  try {
    const brief = await own.wait(createBrief({ ...deps, limit: COUNTED }, own, person, part));
    const notRead = "notRead" in brief ? brief.notRead : [];
    if (brief.status === "done") {
      const documents = await own.wait(Promise.all(brief.sources.map((id) => deps.library.find(person, id))));
      finding = { status: "found", text: brief.text, documents: documents.filter((one) => one !== null), partial: brief.partial, notRead };
    } else {
      const nothing = brief.status === "nothing found" || (brief.status === "refused" && brief.reason === "no documents");
      finding = { status: nothing && notRead.length === 0 ? "nothing found" : "failed", notRead }; // the answer can be in what we haven't read
    }
  } catch {
    // It stays "failed". The record says how long it took, and which models we asked.
  }
  own.end(finding.status);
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

type ReportDeps = Deps & { plan: Plan; write: Write; criticize: Criticize; reports: Reports };

export async function createReport(deps: ReportDeps, envelope: Envelope, person: Person, request: string): Promise<Report> {
  const day = deps.today();
  if (!deps.limit.reserve(person, day)) return { status: "refused", reason: "daily limit" };
  const row = await deps.reports.open(envelope.id, person, request).catch((error) => {
    deps.limit.giveBack(person, day); // there is no report that somebody could finish later
    throw error;
  });
  const result = await runReport(deps, envelope, person, row);
  // Too late, failed or too long is our fault, so it doesn't count. If the person left, the models have worked for them, so it does.
  if (result.status === "failed" || result.status === "refused" || (result.status === "stopped" && result.reason === "too late")) deps.limit.giveBack(person, day);
  return result;
}

/** Works on a report until it is finished. If it began before, it goes on after the last step that was saved. */
export async function runReport(deps: ReportDeps, envelope: Envelope, person: Person, { id, request, version }: Row): Promise<Report> {
  const { steps } = deps.reports, thread = { configurable: { thread_id: id } };
  envelope.report = id;
  envelope.version = `${VERSION} ${REPORT_VERSION} ${WORKFLOW}`;
  envelope.enter("model");
  // TODO 3: `version` is what the last start used. If there is one, and it isn't `envelope.version`, the saved steps no longer fit.
  // Delete them with `steps.deleteThread(id)`. Do it here, before countStart() saves the new version. Why?
  await deps.reports.countStart(id, envelope.version);
  const graph = workflow({ ...deps, research: (part) => lookUp(deps, envelope, person, part) }, envelope, steps);
  let state: Pick<State, "parts" | "planned" | "findings" | "best"> = { parts: [], planned: true, findings: {}, best: null };
  // TODO 1: `await graph.getState(thread)` returns what was saved: `values` is the state, and `tasks` has the steps that aren't finished.
  // (`next` looks better, but it leaves out a step if the process died while that step was being saved.)
  // - Begin with the saved values in `state`, not with an empty one.
  // - If there are `tasks`, call stream() with `null` as the input. That means "go on".
  // - If nothing is saved, call it with `{ request }`, as below. Then `values` has no `request` yet.
  // - If there are values and no tasks, all steps are done. Don't call stream() at all.
  // stream() also needs to know which report this is: put `...thread` into its options. With `durability: "sync"`, it waits until a step
  // is saved before the next one begins.
  try {
    // invoke() would return only the end. If a step fails, all steps before it would be lost.
    for await (const now of await graph.stream({ request }, { streamMode: "values" })) state = now;
  } catch (error) {
    envelope.rounds.push(`stopped: ${reasonOf(error)}`); // too late, or no provider could answer. What we have is still good.
  }
  envelope.enter("validation");
  const result = resultOf(state, envelope.stopped);
  // TODO 3: the steps hold the text of the documents, and nobody needs them any more, so delete them. Does it have to be before or after the
  // next line, if the process can die in between? If deleting fails, the report is still finished: only write it into `envelope.rounds`.
  await deps.reports.finish(id, result);
  return result;
}

/** Call this once at every start, with the reports that the last process has left behind. */
export async function continueReports(deps: ReportDeps, left: Row[], save: (record: RequestRecord) => void, deadlineMs: number) {
  // TODO 2: go through the reports, one after the other. Each one gets its own envelope: `new Envelope(deadlineMs, save)`, with its `person` and `report`.
  // - Find the person in `people`, call runReport(), and end the envelope with `continued: ` and the status.
  // - If the person is gone, or the report began MAX_STARTS times already, finish it as `{ status: "failed" }`, delete its steps, and end with "given up".
  // - If something throws, end with `error: ` and reasonOf(error), and go on with the next report.
}

/** Makes a report out of what the steps have found. Only code, no model. */
function resultOf(state: Pick<State, "parts" | "planned" | "findings" | "best">, stopped: Envelope["stopped"]): Report {
  const { best } = state, found = foundIn(state), parts = state.parts.map((question) => ({ question, status: state.findings[question]?.status ?? "failed" }));
  const notRead = [...new Set(Object.values(state.findings).flatMap((one) => one.notRead))];
  if (found.length === 0) {
    if (parts.length > 0 && parts.every((one) => one.status === "nothing found")) return { status: "nothing found" };
    if (stopped) return { status: "stopped", reason: stopped };
    return notRead.length > 0 ? { status: "refused", reason: "too long", notRead } : { status: "failed" };
  }
  // A draft that nobody has checked never goes out. The briefs can say too much as well, and no critic has read them. So `isBrief` tells the page.
  const text = best ? best.draft : found.map((one) => one.text).join(" ");
  // Only code knows what is missing, so code says it. It is part of the text, so that nobody can forget it.
  const gaps = parts.flatMap(({ question, status }) => (status === "found" ? [] : [`${GAPS[status]}: ${question}`]));
  if (!state.planned) gaps.push("We could not split the request into its topics, so one may be missing.");
  for (const one of found) if (one.partial) gaps.push(`This may be incomplete: ${one.part}`);
  if (notRead.length > 0) gaps.push(`Too long to read: ${notRead.join(", ")}`);
  const sources = [...new Set(found.flatMap((one) => one.documents.map((document) => document.id)))].filter((id) => text.includes(`[${id}]`));
  return { status: "done", text: [text, ...gaps].join("\n\n"), sources, objections: best?.objections ?? [], notRead, isBrief: !best, parts };
}
