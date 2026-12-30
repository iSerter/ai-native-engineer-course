import { type BaseCheckpointSaver, Command, END, interrupt, INTERRUPT, isInterrupted, ReducedValue, Send, START, StateGraph, StateSchema } from "@langchain/langgraph";
import { SpanKind } from "@opentelemetry/api";
import * as z from "zod";
import { createBrief, type Deps } from "./brief.ts";
import { people, type Document, type Person } from "./data.ts";
import { problemsInDraft, type Objection } from "./draft.ts";
import type { Envelope, Stopped } from "./envelope.ts";
import { Known, reasonOf } from "./errors.ts";
import type { Attempt } from "./llm/types.ts";
import { addressOf, type SendMail } from "./mail.ts";
import { VERSION } from "./model.ts";
import { KEY_MS } from "./tracker.ts";
import { REPORT_VERSION } from "./report-models.ts";
import { may } from "./rights.ts";
import { FOR_A_REPORT, noLimit, usedIn } from "./limit.ts";
import type { Reports, Row } from "./reports.ts";
import { traced } from "./telemetry/spans.ts";

/** The slowest part decides when the writer can begin. So no part gets longer than this. */
export const PART_MS = 10_000;
/** Good drafts need one or two rounds. After three, we take the best one that we have. */
export const MAX_ROUNDS = 3;

/** A report that has begun this often without an end probably kills the process itself. A question to the person is an end, and the count starts again. */
export const MAX_STARTS = 3;
/** Count this up when you change the steps or the state below. Then an unfinished report begins again, and doesn't continue with a state that no longer fits. */
const WORKFLOW = 2;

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

/** What the person says about the mail. "expired" comes from code, when nobody has answered. */
export type Answer = "send" | "refuse" | "expired";
/** What we ask the person: may exactly this go to this colleague? Every question has its own ID. */
export type Question = { id: string; to: string; report: Report & { status: "done" }; /** What Atlas wrote, if the person has changed the text. */ was?: string };
/** How it went with the mail. "outdated": a source has changed since. "not allowed": the person lost the right to send it. "unknown": it may be out, and only a look can tell. "not sent": something broke before we tried. */
export type MailStatus = "sent" | "refused" | "expired" | "outdated" | "not allowed" | "unknown" | "not sent";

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
  // The colleague who gets the mail, the answer of the person, and how it went
  recipient: z.string().default(""),
  answer: z.string().default(""),
  mail: z.string().default(""),
});
/** The input of one part. It sees nothing of the others. */
const Part = new StateSchema({ part: z.string() });
type State = typeof State.State;

/** Another round, if there is something to repair and a round is left. Then the person, if somebody shall get the report. */
const again = (state: State) => (state.problems.length > 0 && state.round < MAX_ROUNDS ? "write" : state.recipient ? "ask" : END);

const foundIn = (state: Pick<State, "parts" | "findings">) => state.parts.flatMap((part) => { const finding = state.findings[part]; return finding?.status === "found" ? [{ part, ...finding }] : []; });

/** The workflow: plan, look up all parts at the same time, and gather. Then write, check with code, and ask the critic. In the end, ask the person, and send the mail. */
export function workflow({ plan, research, write, criticize, send }: { plan: Plan; research: Research; write: Write; criticize: Criticize; send: () => Promise<MailStatus> }, envelope: Envelope, steps: BaseCheckpointSaver) {
  const listen: Listen = (attempt) => envelope.attempts.push(attempt);
  return new StateGraph(State)
    .addNode("plan", async ({ request }) => {
      const parts = await envelope.wait(plan(request, envelope.signal, listen)).catch((error) => {
        if (envelope.stopped === "leaving") throw error; // this step isn't finished, so the next copy has to do it again
        return [];
      });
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
    // This stops the workflow until the person has answered. Then the step runs again from its beginning, so nothing else may happen in here.
    .addNode("ask", (state) => ({ answer: interrupt<Omit<Question, "id">, Answer>({ to: state.recipient, report: resultOf(state, null) as Question["report"] }) }))
    .addNode("send", async () => ({ mail: await envelope.wait(send()) }))
    .addEdge(START, "plan")
    .addConditionalEdges("plan", (state) => state.parts.map((part) => new Send("research", { part })), ["research"])
    .addEdge("research", "gather") // waits until every part has an answer
    .addConditionalEdges("gather", (state) => (state.documents.length > 0 ? "write" : END), ["write", END])
    .addEdge("write", "check")
    .addConditionalEdges("check", (state) => (state.problems.length === 0 ? "criticize" : again(state)), ["criticize", "write", "ask", END])
    .addConditionalEdges("criticize", again, ["write", "ask", END])
    .addConditionalEdges("ask", (state) => (state.answer === "send" ? "send" : END), ["send", END])
    .addEdge("send", END)
    .compile({ checkpointer: steps }); // saves the state after every step
}

/** Looks up one part. It always answers, and always in time, so that one part can't take the others with it. */
export async function lookUp(deps: Deps, envelope: Envelope, person: Person, part: string, partMs = PART_MS): Promise<Finding> {
  const own = envelope.branch(partMs);
  let finding: Finding = { status: "failed", notRead: [] };
  try {
    // The whole report has reserved its tokens, so its parts don't do it again.
    const brief = await own.wait(createBrief({ ...deps, limit: noLimit }, own, person, part));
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
  if (envelope.stopped === "leaving") throw new Known("leaving"); // not a finding, and it must not be saved as one
  return finding;
}

export type Report =
  | { status: "done"; text: string; sources: string[]; objections: Objection[]; notRead: string[]; isBrief: boolean; parts: { question: string; status: Finding["status"] }[]; mail?: { to: string; status: MailStatus } }
  | { status: "refused"; reason: "daily limit" }
  | { status: "refused"; reason: "too long"; notRead: string[] }
  | { status: "stopped"; reason: Stopped }
  | { status: "nothing found" }
  | { status: "failed" };
const GAPS = { "nothing found": "We found nothing about this", failed: "We could not look this up" };

export type ReportDeps = Deps & { plan: Plan; write: Write; criticize: Criticize; reports: Reports; sendMail: SendMail };

/** Puts a report into the queue. This is all that happens while the person waits. */
export async function orderReport(deps: ReportDeps, id: string, person: Person, request: string, recipient: Person | null): Promise<{ status: "queued" } | { status: "refused"; reason: "daily limit" }> {
  const day = deps.today();
  if (!(await deps.limit.reserve(person, day, FOR_A_REPORT))) return { status: "refused", reason: "daily limit" };
  await deps.reports.open(id, person, request, day, recipient).catch(async (error) => {
    await deps.limit.settle(person, day, FOR_A_REPORT, 0); // there is no report that somebody could finish later
    throw error;
  });
  return { status: "queued" };
}

/** The report that the person has read, and how it went with the mail. If the workflow didn't come to an end, the row still knows this much. */
function answered({ asks, answer, sendingSince }: Row, mail: string): Report {
  const known = answer === "refuse" ? "refused" : answer === "expired" ? "expired" : sendingSince ? "unknown" : "not sent";
  return { ...asks!.report, mail: { to: asks!.to, status: (mail as MailStatus) || known } };
}

/**
 * Works on a report until it is finished, or until a person has to answer. If it began before, it goes on after the last step that was saved.
 * Returns how it ended, for our record.
 */
export async function runReport(deps: ReportDeps, envelope: Envelope, taken: Row): Promise<string> {
  const { reports } = deps, { id, request } = taken, lease = taken.lease!, person = people.find((one) => one.id === taken.person), thread = { configurable: { thread_id: id } };
  let row = taken;
  envelope.person = row.person;
  envelope.report = id;
  envelope.version = `${VERSION} ${REPORT_VERSION} ${WORKFLOW}`;
  const finish = async (result: Report) => {
    // First the result, then the steps. The other way round, a crash in between would lose both.
    if (!(await reports.finish(id, lease, result))) return "lost";
    // The steps hold the text of the documents, and nobody needs them any more. If this fails, the report is still finished, and cleanUp() tries again.
    await reports.steps.deleteThread(id).catch((error) => envelope.rounds.push(`steps not deleted: ${reasonOf(error)}`));
    // Failed, too late or too long is our fault, so it doesn't count.
    const ourFault = result.status === "failed" || result.status === "refused" || result.status === "stopped";
    if (person) await deps.limit.settle(person, row.day, FOR_A_REPORT, ourFault ? 0 : row.tokens + usedIn(envelope.attempts) || FOR_A_REPORT).catch(() => {});
    return result.status;
  };
  // If the person has answered, the report itself is good, and we never throw it away.
  if (!person || row.starts > MAX_STARTS) return `given up: ${await finish(row.answer ? answered(row, "") : { status: "failed" })}`;
  envelope.enter("model");
  if (row.version !== envelope.version) {
    // A no stays a no. And if we have tried to send the mail, Omar may have it. So don't ask again.
    if (row.answer && (row.answer !== "send" || row.sendingSince)) return finish(answered(row, ""));
    // Other instructions or other steps: begin again. Before we save the new version, or a crash in between would leave old steps that look new.
    await reports.steps.deleteThread(id);
    const begun = await reports.begin(id, lease, envelope.version);
    if (!begun) return "lost";
    row = begun;
  }
  /** Runs after a yes, and maybe a second time if we don't hear from the mail service. */
  const send = async (): Promise<MailStatus> => {
    const { report, to } = row.asks!, reader = people.find((one) => one.id === to)!;
    // The order can be hours old, and so can the answer. May this person still send it?
    if (!may(person, "send_report")) return row.sendingSince ? "unknown" : "not allowed";
    // Is it still about the same documents? If we have tried to send it before, it may already be out.
    for (const source of state.documents) if ((await deps.library.find(person, source.id))?.text !== source.text) return row.sendingSince ? "unknown" : "outdated";
    const ms = await reports.sendingFor(id, lease);
    if (ms === null) throw new Known("another worker has this report");
    if (ms > KEY_MS) return "unknown"; // the mail service may have forgotten our key
    envelope.enter("action");
    // Exactly the text that the person has seen. And the key comes from the report, so every try has the same one.
    await traced("send mail", {}, () => deps.sendMail({ from: addressOf(person), to: addressOf(reader), subject: request, text: report.text }, `report:${id}`, envelope.signal), SpanKind.CLIENT);
    return "sent";
  };
  const graph = workflow({ ...deps, research: (part) => lookUp(deps, envelope, person, part), send }, envelope, reports.stepsFor(id, lease));
  const saved = await graph.getState(thread);
  let state: Pick<State, "parts" | "planned" | "findings" | "best" | "documents" | "mail"> = { parts: [], planned: true, findings: {}, best: null, documents: [], mail: "", ...saved.values };
  let question: Omit<Question, "id"> | null = null;
  // Four cases. The workflow waits for an answer, and we have one. Or a step isn't finished, so go on (that is what `null` means). Or nothing is
  // saved, so begin. Or all steps are done, and only the result is missing.
  const waits = saved.tasks.some((task) => task.interrupts.length > 0), done = saved.tasks.length === 0 && "request" in saved.values;
  const input = waits && row.answer ? new Command({ resume: row.answer }) : saved.tasks.length > 0 ? null : { request, recipient: row.recipient ?? "" };
  const renewing = setInterval(() => void reports.renew(id, lease).then((mine) => { if (!mine) envelope.stop("cancelled"); /* another worker has it now */ }, () => {}), reports.leaseMs / 3);
  // invoke() would return only the end. If a step fails, all steps before it would be lost. "sync" waits until a step is saved before the next one begins.
  const follow = async () => {
    for await (const now of await graph.stream(input as Parameters<typeof graph.stream>[0], { ...thread, durability: "sync", streamMode: "values" })) {
      if (isInterrupted<Omit<Question, "id">>(now)) question = now[INTERRUPT][0]!.value!; // only the question, without the state
      else state = now;
    }
  };
  try {
    if (!done) await envelope.wait(follow()); // never past the deadline, even if the database doesn't answer
  } catch (error) {
    envelope.rounds.push(`stopped: ${reasonOf(error)}`);
    // We are leaving. The steps are saved, so another copy goes on from here, and at once.
    if (envelope.stopped === "leaving") {
      await reports.spend(id, lease, usedIn(envelope.attempts)).catch(() => {});
      return (await reports.release(id, lease)) ? "handed back" : "lost";
    }
    // No provider could answer, or the mail service, or the database. We keep the lease until it runs out, and that is our pause before the next try.
    // The last try ends with what we have. So does a report that takes too long.
    if (!envelope.stopped && row.starts < MAX_STARTS) {
      await reports.spend(id, lease, usedIn(envelope.attempts)).catch(() => {});
      return "try again";
    }
  } finally {
    clearInterval(renewing);
  }
  if (question) await reports.spend(id, lease, usedIn(envelope.attempts)).catch(() => {});
  if (question) return (await reports.wait(id, lease, question)) ? "waiting" : "lost";
  envelope.enter("validation");
  // After an answer, only the text that the person has read counts. send() may have changed the row, so read it again.
  if (row.answer) return finish(answered((await reports.find(person, id)) ?? row, state.mail));
  const result = resultOf(state, envelope.stopped);
  return finish(result.status === "done" && row.recipient ? { ...result, mail: { to: row.recipient, status: "not sent" } } : result);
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
