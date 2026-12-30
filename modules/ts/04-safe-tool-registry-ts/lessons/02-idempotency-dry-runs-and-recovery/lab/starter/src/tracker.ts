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
export const TRIES = 2, PAUSE_MS = 100;
/** How long the tracker surely remembers a key. After that, the same key could create a second task. */
export const KEY_MS = 24 * 60 * 60 * 1000;

export function trackerAt(url: string, tryMs = 2_000): Tracker {
  /**
   * TODO 2: ask up to TRIES times, with a time limit of tryMs for each try, and PAUSE_MS between them.
   * - Give fetch both signals: AbortSignal.any([signal, AbortSignal.timeout(tryMs)]).
   * - No answer in time, no connection, or the codes 409, 429 and 5xx: try again. Send the same `init`, because it has the key.
   * - An answer that `answer.parse` can't read counts as no answer, because the task may exist. Read the body inside the time limit too.
   * - Any other code is our mistake. Throw a normal Error with the code, and don't try again.
   * - If `signal` has ended (signal.throwIfAborted()), stop at once.
   * - After the last try, throw a NoAnswer. It means: we don't know what happened.
   */
  async function send<T>(answer: z.ZodType<T>, path: string, init: RequestInit, signal: AbortSignal): Promise<T> {
    const response = await fetch(url + path, { ...init, signal });
    if (!response.ok) throw new Error(`tracker: http ${response.status}`);
    return answer.parse(await response.json());
  }
  return {
    list: async (team, signal) => (await send(Tasks, `/tasks?team=${encodeURIComponent(team)}`, {}, signal)).map((one) => one.title),
    create: async (task, key, signal) =>
      (await send(Created, "/tasks", { method: "POST", headers: { "content-type": "application/json", "idempotency-key": key }, body: JSON.stringify(task) }, signal)).id,
  };
}
