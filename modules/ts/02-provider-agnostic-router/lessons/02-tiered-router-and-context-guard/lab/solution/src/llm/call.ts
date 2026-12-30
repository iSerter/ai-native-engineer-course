import { anthropic } from "./anthropic.ts";
import { MAX_ATTEMPTS, nextRoute, type Tried } from "./next.ts";
import { ollama } from "./ollama.ts";
import { openai } from "./openai.ts";
import type { Adapter, Attempt, Reply, Route, Task } from "./types.ts";

const adapters: { [provider in Route["provider"]]: Adapter } = { anthropic, openai, ollama };
/** Our key, our access, our settings or a retired model: these don't get better by waiting. */
const TELL_SOMEONE = ["http 400", "http 401", "http 402", "http 403", "http 404", "no credit"];

/** Asks until a reply is good enough. `nextRoute` chooses the model, and every attempt is reported. */
export async function callModel(routes: Route[], task: Task, signal: AbortSignal, report: (attempt: Attempt) => void): Promise<unknown> {
  const tried: Tried[] = [];
  while (tried.length < MAX_ATTEMPTS && !signal.aborted) {
    const route = nextRoute(routes, tried);
    if (!route) break;
    const started = performance.now();
    const { result, value, reply } = await ask(route, task, signal);
    report({
      route: `${route.provider}/${route.model}`,
      result,
      alert: TELL_SOMEONE.includes(result),
      ms: Math.round(performance.now() - started),
      tokensIn: reply?.tokensIn ?? 0,
      tokensOut: reply?.tokensOut ?? 0,
    });
    if (result === "ok") return value;
    tried.push({ route, result });
  }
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
