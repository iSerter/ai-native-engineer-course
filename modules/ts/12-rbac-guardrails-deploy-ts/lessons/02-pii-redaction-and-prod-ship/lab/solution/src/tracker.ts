import { setTimeout } from "node:timers/promises";
import { Client, InsufficientScopeError, SdkHttpError, StreamableHTTPClientTransport, UnauthorizedError } from "@modelcontextprotocol/client";
import * as z from "zod";
import type { Connections } from "./connections.ts";
import type { Person } from "./data.ts";
import { Known } from "./errors.ts";
import type { ToolDefinition } from "./llm/types.ts";

/** The service of another company that keeps the team's tasks. It knows the person, and so the team, from the token. */
export type Tracker = {
  list: (person: Person, signal: AbortSignal) => Promise<string[]>;
  /** Creates a task and returns its ID. The tracker creates one task for each key, however often we ask. */
  create: (person: Person, task: { title: string; because: string }, key: string, signal: AbortSignal) => Promise<string>;
  /** The tools that the tracker has today, in its own words. Don't show them to a model before you have compared them, see approved.ts. */
  offers: (person: Person, signal: AbortSignal) => Promise<ToolDefinition[]>;
  /** Uses one of them. The answer is text from another company. */
  use: (person: Person, name: string, args: Record<string, unknown>, signal: AbortSignal) => Promise<string>;
};
/** The tracker didn't answer. It may have done what we asked, or not. */
export class NoAnswer extends Known {}
/** This person hasn't let Atlas use the tracker, or no longer does. The tracker did nothing. */
export class NotConnected extends Known {}

const Tasks = z.object({ tasks: z.array(z.object({ title: z.string() })) }), Created = z.object({ id: z.string() });
const TRIES = 2, PAUSE_MS = 100, MAX_RENEWALS = 5;
/** How long the tracker surely remembers a key. After that, the same key could create a second task. */
export const KEY_MS = 24 * 60 * 60 * 1000;

export function trackerAt(server: URL, connections: Connections, tryMs = 2_000): Tracker {
  /** Asks twice, with a time limit each. That is safe because every try sends the same request, with the same key. */
  async function ask<T>(person: Person, name: string, signal: AbortSignal, work: (client: Client, signal: AbortSignal) => Promise<{ refused: true } | { refused: false; value: T }>): Promise<T> {
    for (let n = 0, renewals = 0; n < TRIES; n++) {
      if (n + renewals > 0) await setTimeout(PAUSE_MS, undefined, { signal });
      const tokens = await connections.tokensOf(person);
      if (!tokens) {
        // Without a renewal, this person has never signed in. After one, another request may have the new tokens and not have saved them yet, so look again.
        if (renewals === 0 || ++renewals > MAX_RENEWALS) throw new NotConnected("the tracker is not connected");
        n--;
        continue;
      }
      const ends = AbortSignal.any([signal, AbortSignal.timeout(tryMs)]);
      const client = new Client({ name: "atlas-workspace", version: "1.0.0" }, { versionNegotiation: { mode: "auto" } });
      let refused = false;
      try {
        // The provider sends this person's token for the tracker, and gets a new one when it has expired.
        await client.connect(new StreamableHTTPClientTransport(server, { authProvider: connections.providerFor(person), fetch: (url, init) => fetch(url, { ...init, signal: ends }) }), { signal: ends });
        const done = await work(client, ends);
        if (!done.refused) return done.value;
        refused = true;
      } catch (error) {
        signal.throwIfAborted(); // our own request has ended, so stop
        if (error instanceof UnauthorizedError || error instanceof InsufficientScopeError || (error instanceof SdkHttpError && error.status === 401)) {
          // These tokens don't work, and the tracker did nothing. Another request may be getting new ones at this moment, so look again before we ask the person.
          await connections.forget(person, tokens);
          if (++renewals > MAX_RENEWALS) throw new NotConnected("the tracker wants a new sign-in");
          n--;
        }
      } finally {
        void client.close().catch(() => {});
      }
      if (refused) throw new Known(`tracker: refused ${name}`); // it understood us and said no, so that is our mistake
    }
    throw new NoAnswer("the tracker didn't answer");
  }
  /** An answer that we can't read is no answer. */
  const call = <T>(answer: z.ZodType<T>, person: Person, name: string, args: Record<string, unknown>, signal: AbortSignal) => ask<T>(person, name, signal, async (client, signal) => {
    const result = await client.callTool({ name, arguments: args }, { signal });
    return result.isError ? { refused: true } : { refused: false, value: answer.parse(result.structuredContent) };
  });
  // Our own code uses these two, and our model never sees what the tracker writes about them.
  return {
    list: async (person, signal) => (await call(Tasks, person, "list_tasks", {}, signal)).tasks.map((one) => one.title),
    create: async (person, task, key, signal) => (await call(Created, person, "create_task", { ...task, key }, signal)).id,
    offers: (person, signal) => ask<ToolDefinition[]>(person, "tools/list", signal, async (client, signal) =>
      ({ refused: false, value: (await client.listTools(undefined, { signal })).tools.map(({ name, description = "", inputSchema }) => ({ name, description, schema: inputSchema })) })),
    use: async (person, name, args, signal) => JSON.stringify(await call(z.record(z.string(), z.unknown()), person, name, args, signal)),
  };
}
