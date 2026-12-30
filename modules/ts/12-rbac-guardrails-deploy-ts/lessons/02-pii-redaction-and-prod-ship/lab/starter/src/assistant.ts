import { readFileSync } from "node:fs";
import { tokens } from "./budget.ts";
import type { Deps } from "./brief.ts";
import type { Person } from "./data.ts";
import type { Drafts } from "./drafts.ts";
import type { Envelope } from "./envelope.ts";
import { reserveIn, usedIn } from "./limit.ts";
import type { Attempt, StepReply, Talk, ToolDefinition } from "./llm/types.ts";
import { versionOf } from "./model.ts";
import { Registry, type Session, type Task } from "./tools/registry.ts";
import { trackerTools } from "./tools/tracker-tools.ts";
import { ours } from "./tools/workspace.ts";
import type { Tracker } from "./tracker.ts";
import { within } from "./within.ts";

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
export async function draftTasks(deps: Pick<Deps, "library" | "limit" | "window" | "today"> & { nextStep: NextStep; drafts: Drafts; tracker: Tracker; /** Only for tests and demos. */ approved?: ToolDefinition[] }, envelope: Envelope, person: Person, request: string): Promise<Drafted> {
  const day = deps.today();
  const drafts: Task[] = [], session: Session = { person, library: deps.library, keep: (task) => void drafts.push(task), signal: envelope.signal, tasks: () => deps.tracker.list(person, envelope.signal) };
  const registry = new Registry([...ours, ...(await envelope.wait(trackerTools(deps.tracker, person, envelope, deps.approved)))]);
  const tools = registry.definitions(person), version = versionOf({ instructions: ASSISTANT, repair: "", schema: tools, maxOutput: MAX_OUTPUT });
  const talk: Talk = { prompt: { name: "assistant", version }, instructions: ASSISTANT, request, tools, steps: [], maxOutput: MAX_OUTPUT };
  envelope.version = version;
  let complete = false, counted = 0;
  try {
    while (!complete && talk.steps.length < MAX_STEPS) {
      const size = tokens(JSON.stringify(talk)) + MAX_OUTPUT, before = envelope.attempts.length;
      if (size > deps.window) break;
      // Every step sends the whole conversation again, so every step has to fit into the day.
      if (!(await reserveIn(envelope, deps.limit, person, day, size))) {
        if (talk.steps.length === 0) return { status: "refused", reason: "daily limit" };
        break;
      }
      envelope.enter("model");
      const asking = deps.nextStep(talk, envelope.signal, (attempt) => envelope.attempts.push(attempt));
      const { text, calls } = await envelope.wait(asking).finally(async () => {
        if (envelope.stopped === "cancelled") await within(200, asking).catch(() => {}); // the last call has to tell us first how it ended
        const used = usedIn(envelope.attempts.slice(before), size);
        counted += used;
        await deps.limit.settle(person, day, size, used).catch(() => {});
      });
      if (calls.length === 0) complete = true;
      else talk.steps.push({ text, calls, results: await envelope.wait(registry.runAll(calls, session, (run) => envelope.tools.push(run))) });
    }
  } catch {
    // Too late, or no provider could answer. The drafts that we have are still good.
  }
  if (drafts.length === 0 && !complete) {
    if (envelope.stopped !== "cancelled") await deps.limit.settle(person, day, counted, 0).catch(() => {}); // our fault, so it doesn't count
    return { status: "failed" };
  }
  // The drafts come from our own list. What the model says about them at the end is only its opinion.
  await deps.drafts.save(person, drafts);
  return { status: "done", drafts, complete };
}
