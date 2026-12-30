import { anthropic } from "./anthropic.ts";
import { MAX_ATTEMPTS, nextRoute, type Tried } from "./next.ts";
import { ollama } from "./ollama.ts";
import { openai } from "./openai.ts";
import type { Adapter, Attempt, Reply, Route, StepReply, Talk, Task } from "./types.ts";

const adapters: { [provider in Route["provider"]]: Adapter } = { anthropic, openai, ollama };
/** Our key, our access, our settings or a retired model: these don't get better by waiting. */
const TELL_SOMEONE = ["http 400", "http 401", "http 402", "http 403", "http 404", "no credit"];

/** Nobody gave a reply that we can use as it is. `texts` are the replies that came, and parts of them can still be good. */
export class NoUsableReply extends Error {
  readonly texts: string[];
  constructor(texts: string[]) {
    super("no model gave a usable answer");
    this.texts = texts;
  }
}

/** If the last reply was rejected, the next attempt hears why. */
export const withProblems = (task: Task, problems: string[]): Task =>
  problems.length === 0 ? task : { ...task, instructions: [task.instructions, "", task.repair, ...problems.map((problem) => `- ${problem}`)].join("\n") };

/** Asks until a reply is good enough. `nextRoute` chooses the model, and every attempt is reported. */
export async function callModel(routes: Route[], task: Task, signal: AbortSignal, report: (attempt: Attempt) => void): Promise<unknown> {
  const tried: Tried[] = [], texts: string[] = [];
  const end = performance.now() + task.timeMs;
  let problems: string[] = [];
  while (tried.length < MAX_ATTEMPTS && !signal.aborted) {
    const route = nextRoute(routes, tried);
    const started = performance.now(), left = Math.floor(end - started);
    if (!route || left <= 0) break;
    const { result, value, reply, ...rest } = await ask({ ...route, timeoutMs: Math.min(route.timeoutMs, left) }, withProblems(task, problems), signal);
    problems = rest.problems ?? [];
    report({
      route: `${route.provider}/${route.model}`,
      result,
      problems,
      alert: TELL_SOMEONE.includes(result),
      ms: Math.round(performance.now() - started),
      tokensIn: reply?.tokensIn ?? 0,
      tokensOut: reply?.tokensOut ?? 0,
    });
    if (result === "ok") return value;
    tried.push({ route, result });
    if (reply && ["rejected", "cut off"].includes(result)) texts.push(reply.text); // never the text of a model that declined
  }
  throw new NoUsableReply(texts);
}

type Outcome = { result: string; value?: unknown; reply?: Reply; problems?: string[] };

async function ask(route: Route, task: Task, signal: AbortSignal): Promise<Outcome> {
  const adapter = adapters[route.provider], sent = await send(route, adapter.request(route, task), adapter.read, signal);
  if (!sent.reply) return { result: sent.result };
  const { reply } = sent;
  if (reply.end !== "complete") return { result: reply.end, reply };
  let value: unknown;
  try {
    value = JSON.parse(reply.text);
  } catch {
    return { result: "rejected", reply, problems: ["reply: not valid JSON"] };
  }
  const problems = task.check(value);
  return problems.length === 0 ? { result: "ok", value, reply } : { result: "rejected", reply, problems };
}

/** The next step of a conversation with tools. If a provider can't answer, another one goes on, because our steps fit all of them. */
export async function callStep(routes: Route[], talk: Talk, signal: AbortSignal, report: (attempt: Attempt) => void): Promise<StepReply> {
  const tried: Tried[] = [];
  while (tried.length < MAX_ATTEMPTS && !signal.aborted) {
    const route = nextRoute(routes, tried);
    if (!route) break;
    const adapter = adapters[route.provider], started = performance.now();
    const { reply, result: problem } = await send(route, adapter.toolRequest(route, talk), adapter.readStep, signal);
    const result = !reply ? problem : reply.end === "complete" ? "ok" : reply.end;
    report({ route: `${route.provider}/${route.model}`, result, problems: [], alert: TELL_SOMEONE.includes(result), ms: Math.round(performance.now() - started), tokensIn: reply?.tokensIn ?? 0, tokensOut: reply?.tokensOut ?? 0 });
    if (reply && result === "ok") return reply;
    tried.push({ route, result });
  }
  throw new NoUsableReply([]);
}

/** Sends one request and reads the reply. If that fails, `result` says why. */
async function send<T>(route: Route, { path, headers, body }: ReturnType<Adapter["request"]>, read: (body: any) => T, signal: AbortSignal): Promise<{ result: string; reply?: T }> {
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
  try {
    return { result: "ok", reply: read(JSON.parse(text)) };
  } catch {
    return { result: "unusable" };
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
