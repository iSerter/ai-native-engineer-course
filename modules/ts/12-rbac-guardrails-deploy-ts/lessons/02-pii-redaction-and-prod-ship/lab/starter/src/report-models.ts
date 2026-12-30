import { Known } from "./errors.ts";
import { readFileSync } from "node:fs";
import { Critique, Draft, problemsInCritique, Questions, type Objection } from "./draft.ts";
import { callModel } from "./llm/call.ts";
import type { Route } from "./llm/types.ts";
import { REPAIR, versionOf } from "./model.ts";
import { savedAttempt } from "./models.ts";
import type { Criticize, Job, Plan, Write } from "./report.ts";
import { problemsOf } from "./rules.ts";
import { schemaFor } from "./schema.ts";

const prompt = (name: string) => readFileSync(new URL(`../prompts/${name}.md`, import.meta.url), "utf8").trim();
const named = <Release extends Parameters<typeof versionOf>[0]>(name: string, release: Release) => ({ ...release, prompt: { name, version: versionOf(release) } });
export const PLANNER = named("planner", { instructions: prompt("planner"), repair: REPAIR, schema: schemaFor(Questions), maxOutput: 300 });
export const WRITER = named("writer", { instructions: prompt("writer"), repair: REPAIR, schema: schemaFor(Draft), maxOutput: 400 });
export const CRITIC = named("critic", { instructions: prompt("critic"), repair: REPAIR, schema: schemaFor(Critique), maxOutput: 600 });
export const REPORT_VERSION = [PLANNER, WRITER, CRITIC].map(versionOf).join(" ");
/** For one step with its retry. Six slow steps take longer than a report may, and then the deadline ends the loop. */
const CALL_MS = 15_000;

const about = ({ question, documents }: Job) => ({ question, documents: documents.map(({ id, title, text }) => ({ id, title, text })) });
export const writerInput = (job: Job, last: Parameters<Write>[1]) => JSON.stringify({ ...about(job), ...(last && { your_last_draft: last.draft, problems: last.problems }) });
export const criticInput = (job: Job, draft: string) => JSON.stringify({ ...about(job), report: draft });

type Reporters = { plan: Plan; write: Write; criticize: Criticize };
export const reportersFrom = (routes: Route[]): Reporters => ({
  async plan(request, signal, report) {
    const task = { ...PLANNER, input: JSON.stringify({ request }), timeMs: CALL_MS, check: (value: unknown) => problemsOf(Questions.safeParse(value).error) };
    return Questions.parse(await callModel(routes, task, signal, report)).questions;
  },
  async write(job, last, signal, report) {
    const task = { ...WRITER, input: writerInput(job, last), timeMs: CALL_MS, check: (value: unknown) => problemsOf(Draft.safeParse(value).error) };
    return Draft.parse(await callModel(routes, task, signal, report)).report;
  },
  async criticize(job, draft, signal, report) {
    const task = { ...CRITIC, input: criticInput(job, draft), timeMs: CALL_MS, check: (value: unknown) => problemsInCritique(value, draft) };
    return Critique.parse(await callModel(routes, task, signal, report)).goes_too_far;
  },
});

type Saved = { question: string; documents: string[]; rounds: { report: string; goes_too_far: Objection[] }[] };
/** What a real planner, writer and critic answered once. */
export function savedReporters(): Reporters {
  const read = (name: string) => JSON.parse(readFileSync(new URL(`../replies/${name}.json`, import.meta.url), "utf8"));
  const { reports } = read("reports") as { reports: Saved[] }, { plans } = read("plans") as { plans: { request: string; questions: string[] }[] };
  const roundsFor = (job: Job) => {
    const saved = reports.find((one) => one.question === job.question && one.documents.join() === job.documents.map((document) => document.id).join());
    if (!saved) throw new Known("there is no saved report for this question and these documents");
    return saved.rounds;
  };
  return {
    async plan(request, _signal, report) {
      const plan = plans.find((one) => one.request === request);
      if (!plan) throw new Known("there is no saved plan for this request");
      report(savedAttempt(PLANNER.instructions + request, plan.questions));
      return plan.questions;
    },
    async write(job, last, _signal, report) {
      const rounds = roundsFor(job), next = rounds[last ? rounds.findIndex((one) => one.report === last.draft) + 1 : 0];
      if (!next) throw new Known("there is no saved draft for one more round");
      report(savedAttempt(WRITER.instructions + writerInput(job, last), next.report));
      return next.report;
    },
    async criticize(job, draft, _signal, report) {
      const round = roundsFor(job).find((one) => one.report === draft);
      if (!round) throw new Known("there is no saved critique of this draft");
      report(savedAttempt(CRITIC.instructions + criticInput(job, draft), round.goes_too_far));
      return round.goes_too_far;
    },
  };
}
