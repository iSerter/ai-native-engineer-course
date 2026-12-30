import { setTimeout } from "node:timers/promises";
import * as z from "zod";

/** The service of another company that keeps the team's tasks. */
export type Tracker = {
  list: (team: string, signal: AbortSignal) => Promise<string[]>;
  /** Creates a task and returns its ID. The tracker creates one task for each key, however often we ask. */
  create: (task: { team: string; title: string; because: string }, key: string, signal: AbortSignal) => Promise<string>;
};
/** The tracker didn't answer. It may have done what we asked, or not. */
export class NoAnswer extends Error {}

const Tasks = z.array(z.object({ title: z.string() })), Created = z.object({ id: z.string() });
const TRIES = 2, PAUSE_MS = 100;
/** How long the tracker surely remembers a key. After that, the same key could create a second task. */
export const KEY_MS = 24 * 60 * 60 * 1000;

export function trackerAt(url: string, tryMs = 2_000): Tracker {
  /** Asks twice, with a time limit each. That is safe because every try sends the same request, with the same key. */
  async function send<T>(answer: z.ZodType<T>, path: string, init: RequestInit, signal: AbortSignal): Promise<T> {
    for (let n = 0; n < TRIES; n++) {
      if (n > 0) await setTimeout(PAUSE_MS, undefined, { signal });
      let response;
      try {
        response = await fetch(url + path, { ...init, signal: AbortSignal.any([signal, AbortSignal.timeout(tryMs)]) });
        if (response.ok) return answer.parse(await response.json()); // an answer that we can't read is no answer
      } catch {
        signal.throwIfAborted(); // our own request has ended, so stop
        continue;
      }
      // 409: the first try is still running. 429 and 5xx can get better too. Anything else is our mistake.
      if (response.status !== 409 && response.status !== 429 && response.status < 500) throw new Error(`tracker: http ${response.status}`);
    }
    throw new NoAnswer("the tracker didn't answer");
  }
  return {
    list: async (team, signal) => (await send(Tasks, `/tasks?team=${encodeURIComponent(team)}`, {}, signal)).map((one) => one.title),
    create: async (task, key, signal) =>
      (await send(Created, "/tasks", { method: "POST", headers: { "content-type": "application/json", "idempotency-key": key }, body: JSON.stringify(task) }, signal)).id,
  };
}
