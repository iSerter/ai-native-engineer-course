import { anthropic } from "./anthropic.ts";
import { ollama } from "./ollama.ts";
import { openai } from "./openai.ts";
import type { Adapter, Attempt, Reply, Route, Task } from "./types.ts";

const adapters: { [provider in Route["provider"]]: Adapter } = { anthropic, openai, ollama };
/** Our key, our access, our settings or a retired model: these don't get better by waiting. */
const TELL_SOMEONE = ["http 400", "http 401", "http 402", "http 403", "http 404", "no credit"];

/** Asks one route after the other until a reply is good enough. Every attempt is reported. */
export async function callModel(routes: Route[], task: Task, signal: AbortSignal, report: (attempt: Attempt) => void): Promise<unknown> {
  // TODO 3: this asks only the first route, and tells nobody how it went.
  //   - Ask the next route when the result isn't "ok".
  //   - Report every attempt: route ("provider/model"), result, alert (is it in TELL_SOMEONE?), ms and tokens.
  //   - When the signal is aborted, nobody is waiting any more. Don't ask another model.
  const { result, value } = await ask(routes[0]!, task, signal);
  if (result === "ok") return value;
  throw new Error("no model gave a usable answer");
}

type Outcome = { result: string; value?: unknown; reply?: Reply };

async function ask(route: Route, task: Task, signal: AbortSignal): Promise<Outcome> {
  const adapter = adapters[route.provider], { path, headers, body } = adapter.request(route, task);
  let text: string;
  try {
    const response = await fetch(route.url + path, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
      // We never follow a redirect, or our key and the documents could go to another address. So a redirect is a failed answer.
      // Don't write "error" here: with it, some versions of Node 22 and 24 can lose the signal below, and a call that stands still never ends (undici issue 4627).
      redirect: "manual",
      signal: AbortSignal.any([signal, AbortSignal.timeout(route.timeoutMs)]),
    });
    if (!response.ok) return { result: await errorName(response) };
    text = await response.text();
  } catch (error) {
    if (signal.aborted) return { result: "stopped" };
    return { result: error instanceof Error && error.name === "TimeoutError" ? "timeout" : "no connection" };
  }
  let reply: Reply;
  try {
    reply = adapter.read(JSON.parse(text));
  } catch {
    return { result: "unusable" };
  }
  if (reply.end !== "complete") return { result: reply.end, reply };
  try {
    const value: unknown = JSON.parse(reply.text);
    return task.accept(value) ? { result: "ok", value, reply } : { result: "rejected", reply };
  } catch {
    return { result: "rejected", reply };
  }
}

/** A 429 can mean "too fast" or "no money left". The error text can repeat our input, so it stays out of the record. */
async function errorName(response: Response): Promise<string> {
  if (response.status !== 429) {
    response.body?.cancel().catch(() => {});
    return `http ${response.status}`;
  }
  const text = await response.text().catch(() => "");
  return text.includes('"insufficient_quota"') ? "no credit" : "http 429";
}
