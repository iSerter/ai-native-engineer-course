import { Known } from "../errors.ts";
import { setTimeout as sleep } from "node:timers/promises";
import { anthropic } from "./anthropic.ts";
import { MAX_ATTEMPTS, MODEL_MS, nextRoute, type Tried } from "./next.ts";
import { eventsIn } from "../events.ts";
import { ollama } from "./ollama.ts";
import { tracedCall } from "../telemetry/model-call.ts";
import { openai } from "./openai.ts";
import { pauseFor, waitIn } from "./pause.ts";
import type { Adapter, Attempt, Heard, Reply, Route, StepReply, Talk, Task } from "./types.ts";

const adapters: { [provider in Route["provider"]]: Adapter } = { anthropic, openai, ollama };
/** Our key, our access, our settings or a retired model: these don't get better by waiting. */
const TELL_SOMEONE = ["http 400", "http 401", "http 402", "http 403", "http 404", "no credit"];

/** Nobody gave a reply that we can use as it is. `texts` are the replies that came, and parts of them can still be good. */
export class NoUsableReply extends Known {
  readonly texts: string[];
  constructor(texts: string[]) {
    super("no model gave a usable answer");
    this.texts = texts;
  }
}

/** If the last reply was rejected, the next attempt hears why. */
export const withProblems = (task: Task, problems: string[]): Task =>
  problems.length === 0 ? task : { ...task, instructions: [task.instructions, "", task.repair, ...problems.map((problem) => `- ${problem}`)].join("\n") };

/** Hears the whole text so far, each time when there is more of it. The next attempt starts again with an empty text. */
export type OnText = (text: string, attempt: number) => void;

/** Asks until a reply is good enough. `nextRoute` chooses the model, and every attempt is reported. With `onText`, the replies are streamed. */
export async function callModel(routes: Route[], task: Task, signal: AbortSignal, report: (attempt: Attempt) => void, onText?: OnText): Promise<unknown> {
  const tried: Tried[] = [], texts: string[] = [];
  const end = performance.now() + task.timeMs;
  let problems: string[] = [], pauses = 0;
  while (tried.length < MAX_ATTEMPTS && !signal.aborted) {
    const route = nextRoute(routes, tried);
    const started = performance.now(), left = Math.floor(end - started);
    if (!route || left <= 0) break;
    const attempt = tried.length + 1;
    onText?.("", attempt);
    const { result, value, reply, waitMs, ...rest } = await tracedCall(route, task, () => ask({ ...route, timeoutMs: Math.min(route.timeoutMs, left) }, withProblems(task, problems), signal, onText && ((text) => onText(text, attempt))));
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
    const pause = pauseFor(result, waitMs ?? null, pauses + 1, end - performance.now());
    if (pause !== null && (await slept(pause, signal))) { pauses++; continue; } // the same model again, and this doesn't count as an attempt
    tried.push({ route, result });
    if (reply && ["rejected", "cut off", "timeout", "no connection"].includes(result)) texts.push(reply.text); // never the text of a model that declined
  }
  throw new NoUsableReply(texts);
}

/** Waits, and returns false if the request has ended in the meantime. */
const slept = (ms: number, signal: AbortSignal) => sleep(ms, true, { signal }).catch(() => false);

type Outcome = { result: string; waitMs?: number | null; value?: unknown; reply?: Reply; problems?: string[] };

async function ask(route: Route, task: Task, signal: AbortSignal, onText?: (text: string) => void): Promise<Outcome> {
  const adapter = adapters[route.provider], heard: Heard = { text: "", end: "unusable", tokensIn: 0, tokensOut: 0, done: false };
  const sent = await send(route, adapter.request(route, task), adapter.read, signal, onText && ((response) => listen(adapter, heard, response, onText)));
  if (!sent.reply && heard.text) return { result: sent.result, reply: heard }; // the stream broke off, but what we have can still be good
  if (!sent.reply) return { result: sent.result, waitMs: sent.waitMs };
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
  const tried: Tried[] = [], end = performance.now() + MODEL_MS;
  let pauses = 0;
  while (tried.length < MAX_ATTEMPTS && !signal.aborted) {
    const route = nextRoute(routes, tried);
    if (!route) break;
    const adapter = adapters[route.provider], started = performance.now();
    const { reply, result, waitMs } = await tracedCall(route, talk, async () => {
      const { reply, result: problem, waitMs } = await send(route, adapter.toolRequest(route, talk), adapter.readStep, signal);
      return { reply, waitMs, result: !reply ? problem : reply.end === "complete" ? "ok" : reply.end };
    });
    report({ route: `${route.provider}/${route.model}`, result, problems: [], alert: TELL_SOMEONE.includes(result), ms: Math.round(performance.now() - started), tokensIn: reply?.tokensIn ?? 0, tokensOut: reply?.tokensOut ?? 0 });
    if (reply && result === "ok") return reply;
    const pause = pauseFor(result, waitMs ?? null, pauses + 1, end - performance.now());
    if (pause !== null && (await slept(pause, signal))) { pauses++; continue; }
    tried.push({ route, result });
  }
  throw new NoUsableReply([]);
}

/** Puts a streamed reply together. A stream that stops before its last event is as bad as no connection. */
async function listen(adapter: Adapter, heard: Heard, response: Response, onText: (text: string) => void): Promise<Reply> {
  for await (const event of eventsIn(response.body!)) {
    const before = heard.text;
    adapter.hear(heard, event);
    if (heard.text !== before) onText(heard.text);
    if (heard.done) return heard;
  }
  throw new Error("the stream broke off");
}

/** Sends one request and reads the reply. If that fails, `result` says why. With `stream`, the reply comes in events. */
async function send<T>(route: Route, { path, headers, body }: ReturnType<Adapter["request"]>, read: (body: any) => T, signal: AbortSignal, stream?: (response: Response) => Promise<T>): Promise<{ result: string; waitMs?: number | null; reply?: T }> {
  let text: string;
  try {
    const response = await fetch(route.url + path, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(stream ? { ...body, stream: true } : body),
      // We never follow a redirect, or our key and the documents could go to another address. So a redirect is a failed answer.
      // Don't write "error" here: with it, some versions of Node 22 and 24 can lose the signal below, and a call that stands still never ends (undici issue 4627).
      redirect: "manual",
      signal: AbortSignal.any([signal, AbortSignal.timeout(route.timeoutMs)]),
    });
    if (!response.ok) return { result: await errorName(response), waitMs: waitIn(response.headers) };
    if (stream) return { result: "ok", reply: await stream(response) };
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

/** What OpenAI and Anthropic write into a 429 when it is about money, and not about speed. */
const NO_CREDIT = /"(insufficient_quota|credit_balance_exhausted|billing_not_active|(api_key|project|organization)_spend_limit_exceeded|organization_usage_limit_exceeded|enforced_spend_limit_reached)"/;
/** A 429 can mean "too fast" or "no money left", and then waiting doesn't help. The error text can repeat our input, so it stays out of the record. */
async function errorName(response: Response): Promise<string> {
  if (response.status !== 429) {
    response.body?.cancel().catch(() => {});
    return `http ${response.status}`;
  }
  const text = await response.text().catch(() => "");
  return NO_CREDIT.test(text) ? "no credit" : "http 429";
}
