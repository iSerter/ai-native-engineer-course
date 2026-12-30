import { readFileSync } from "node:fs";
import { tokens } from "./budget.ts";
import type { Deps } from "./brief.ts";
import type { Person } from "./data.ts";
import type { Drafts } from "./drafts.ts";
import type { Envelope } from "./envelope.ts";
import type { Attempt, StepReply, Talk } from "./llm/types.ts";
import { versionOf } from "./model.ts";
import type { Session, Task } from "./tools/registry.ts";
import { workspace } from "./tools/workspace.ts";
import type { Tracker } from "./tracker.ts";

export const ASSISTANT = readFileSync(new URL("../prompts/assistant.md", import.meta.url), "utf8").trim();
/** Real runs took between 4 and 11 steps. */
export const MAX_STEPS = 12;
const MAX_OUTPUT = 1_500;

/** A conversation goes in, and the next step comes out: text, tool calls, or both. */
export type NextStep = (talk: Talk, signal: AbortSignal, report: (attempt: Attempt) => void) => Promise<Pick<StepReply, "text" | "calls">>;
export type Drafted =
  | { status: "done"; drafts: Task[]; complete: boolean }
  | { status: "refused"; reason: "daily limit" }
  | { status: "failed" };

/** Lets the model use our tools until it is done. */
export async function draftTasks(deps: Pick<Deps, "library" | "limit" | "window" | "today"> & { nextStep: NextStep; drafts: Drafts; tracker: Tracker }, envelope: Envelope, person: Person, request: string): Promise<Drafted> {
  const day = deps.today();
  if (!deps.limit.reserve(person, day)) return { status: "refused", reason: "daily limit" };
  const drafts: Task[] = [], session: Session = { person, library: deps.library, keep: (task) => void drafts.push(task), signal: envelope.signal, tasks: () => deps.tracker.list(person, envelope.signal) };
  const tools = workspace.definitions(), version = versionOf({ instructions: ASSISTANT, repair: "", schema: tools, maxOutput: MAX_OUTPUT });
  const talk: Talk = { prompt: { name: "assistant", version }, instructions: ASSISTANT, request, tools, steps: [], maxOutput: MAX_OUTPUT };
  envelope.version = version;
  envelope.enter("model");
  let complete = false;
  try {
    while (!complete && talk.steps.length < MAX_STEPS && tokens(JSON.stringify(talk)) + MAX_OUTPUT <= deps.window) {
      const { text, calls } = await envelope.wait(deps.nextStep(talk, envelope.signal, (attempt) => envelope.attempts.push(attempt)));
      if (calls.length === 0) complete = true;
      else talk.steps.push({ text, calls, results: await envelope.wait(workspace.runAll(calls, session, (run) => envelope.tools.push(run))) });
    }
  } catch {
    // Too late, or no provider could answer. The drafts that we have are still good.
  }
  if (drafts.length === 0 && !complete) {
    if (envelope.stopped !== "cancelled") deps.limit.giveBack(person, day);
    return { status: "failed" };
  }
  // The drafts come from our own list. What the model says about them at the end is only its opinion.
  await deps.drafts.save(person, drafts);
  return { status: "done", drafts, complete };
}
