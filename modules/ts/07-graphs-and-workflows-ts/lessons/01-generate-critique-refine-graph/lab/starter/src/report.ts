import { END, ReducedValue, START, StateGraph, StateSchema } from "@langchain/langgraph";
import * as z from "zod";
import { createBrief, type Deps, type Result } from "./brief.ts";
import type { Document, Person } from "./data.ts";
import { problemsInDraft, type Objection } from "./draft.ts";
import type { Envelope } from "./envelope.ts";
import { reasonOf } from "./errors.ts";
import type { Attempt } from "./llm/types.ts";
import { REPORT_VERSION } from "./report-models.ts";
import { withoutSources } from "./rules.ts";

/** Good drafts need one or two rounds. After three, we take the best one that we have. */
export const MAX_ROUNDS = 3;

export type Job = { question: string; documents: Document[] };
type Listen = (attempt: Attempt) => void;
/** Writes a draft. From the second round on, it gets its last draft and what is wrong with it. */
export type Write = (job: Job, last: { draft: string; problems: string[] } | null, signal: AbortSignal, report: Listen) => Promise<string>;
/** Finds the statements that say more than the documents. */
export type Criticize = (job: Job, draft: string, signal: AbortSignal, report: Listen) => Promise<Objection[]>;

/** A draft that the critic has read. */
type Checked = { draft: string; objections: Objection[] };
// TODO 3: LangGraph calls this for every new value of `best`, and saves what it returns. For now, the last draft wins.
// Keep the draft with fewer objections. With the same number, keep the old one. Each of the two can be null.
const better = (old: Checked | null, now: Checked | null) => now;

/** Everything that the steps share. Each step returns only the fields that it changes. */
const State = new StateSchema({
  question: z.string(),
  documents: z.custom<Document[]>(),
  round: z.number().default(0),
  draft: z.string().default(""),
  problems: z.array(z.string()).default(() => []),
  // The last draft isn't always the best one. So this field has its own rule for a new value.
  best: new ReducedValue(z.custom<Checked | null>().default(null), { reducer: better }),
});
type State = typeof State.State;

/**
 * Another round, if there is something to repair.
 * TODO 2: nothing ends this loop when the critic always finds something. LangGraph stops it after 25 steps, with an error.
 * `state.round` says how many drafts there are. Go on only while a round is left.
 */
const again = (state: State) => (state.problems.length > 0 ? "write" : END);

/** The workflow: write, check with code, then ask the critic. Both can send the draft back. */
export function workflow(write: Write, criticize: Criticize, envelope: Envelope) {
  const listen: Listen = (attempt) => envelope.attempts.push(attempt);
  return new StateGraph(State)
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
    .addEdge(START, "write")
    .addEdge("write", "check")
    .addConditionalEdges("check", (state) => (state.problems.length === 0 ? "criticize" : again(state)), ["criticize", "write", END])
    .addConditionalEdges("criticize", again, ["write", END])
    .compile();
}

export type Report = Exclude<Result, { status: "done" }> | { status: "done"; text: string; sources: string[]; objections: Objection[]; notRead: string[]; isBrief: boolean };

/** A brief finds the documents. Then the workflow writes a text about them that a manager can read. */
export async function createReport(deps: Deps & { write: Write; criticize: Criticize }, envelope: Envelope, person: Person, question: string): Promise<Report> {
  const brief = await createBrief(deps, envelope, person, question);
  if (brief.status !== "done") return brief;
  envelope.version = `${envelope.version} ${REPORT_VERSION}`;
  envelope.enter("model");
  let best: Checked | null = null;
  try {
    const documents = (await envelope.wait(Promise.all(brief.sources.map((id) => deps.library.find(person, id))))).filter((one) => one !== null);
    // TODO 3: invoke() returns only the end. If a step fails, all rounds before it are lost.
    // `await graph.stream(input, { streamMode: "values" })` gives the state after every step. Use it with `for await`, and remember `best`.
    best = (await workflow(deps.write, deps.criticize, envelope).invoke({ question, documents })).best;
  } catch (error) {
    envelope.rounds.push(`stopped: ${reasonOf(error)}`); // too late, or no provider could answer. What we have is still good.
  }
  envelope.enter("validation");
  // A draft that nobody has checked never goes out. The brief can say too much as well, and no critic has read it. So `isBrief` tells the page.
  if (!best) return { status: "done", text: brief.text, sources: brief.sources, objections: [], notRead: brief.notRead, isBrief: true };
  return { status: "done", text: best.draft, sources: brief.sources.filter((id) => best.draft.includes(`[${id}]`)), objections: best.objections, notRead: brief.notRead, isBrief: false };
}
