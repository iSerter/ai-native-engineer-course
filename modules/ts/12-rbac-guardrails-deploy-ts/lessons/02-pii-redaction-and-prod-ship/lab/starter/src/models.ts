import { Known } from "./errors.ts";
import { readFileSync } from "node:fs";
import { setTimeout } from "node:timers/promises";
import type { NextStep } from "./assistant.ts";
import { callModel, callStep } from "./llm/call.ts";
import { MODEL_MS } from "./llm/next.ts";
import type { Attempt, Route, ToolCall } from "./llm/types.ts";
import { CURRENT, INSTRUCTIONS, MAX_OUTPUT, promptFor, REPAIR, SCHEMA, type AskModel } from "./model.ts";
import { problemsIn } from "./rules.ts";

const { parts } = JSON.parse(readFileSync(new URL("../replies/stream.json", import.meta.url), "utf8")) as { parts: [ms: number, text: string][] };
/** Writes a saved reply as fast as a real model wrote the one in stream.json. */
async function play(reply: string, signal: AbortSignal, onText: (text: string) => void) {
  const all = parts.reduce((sum, [, text]) => sum + text.length, 0);
  let now = 0, written = 0;
  for (const [ms, text] of parts) {
    await setTimeout(ms - now, undefined, { signal });
    now = ms;
    written += text.length;
    onText(reply.slice(0, Math.round((written / all) * reply.length)));
  }
}

/** Nobody counted the tokens of the saved replies. So we take about 3 bytes for each token, and the daily limit works without a key too. */
export function savedAttempt(input: string, reply: unknown): Attempt {
  const about = (text: string) => Math.ceil(Buffer.byteLength(text) / 3);
  return { route: "saved reply", result: "ok", problems: [], alert: false, ms: 0, tokensIn: about(input), tokensOut: about(JSON.stringify(reply)) };
}

/** Replies that a real model gave once. Free, and the same every time. */
export function savedModel(file = new URL("../replies/briefs.json", import.meta.url)): AskModel {
  const { replies } = JSON.parse(readFileSync(file, "utf8")) as { replies: { question: string; documents: string[]; reply: unknown }[] };
  return async (question, documents, signal, report, onText) => {
    const saved = replies.find((one) => one.question === question);
    if (!saved) throw new Known(`there is no saved reply for this question. Try: ${replies.map((one) => `"${one.question}"`).join(", ")}`);
    if (documents.map((one) => one.id).join() !== saved.documents.join()) throw new Known(`the saved reply is for the documents ${saved.documents.join(", ")}, and the search found others`);
    if (onText) await play(JSON.stringify(saved.reply), signal, (text) => onText(text, 1));
    report(savedAttempt(INSTRUCTIONS + JSON.stringify(SCHEMA) + promptFor(question, documents), saved.reply));
    return saved.reply;
  };
}

/** The same model on a bad day. It stops waiting when the signal says so. */
export const slowly = (askModel: AskModel, ms: number): AskModel => async (question, documents, signal, ...rest) => {
  await setTimeout(ms, undefined, { signal });
  return askModel(question, documents, signal, ...rest);
};

/** The same model, but its first reply isn't good enough, so it has to write a second one. */
export const stumbling = (askModel: AskModel): AskModel => async (question, documents, signal, report, onText, prompt) => {
  if (onText) await askModel(question, documents, signal, report, onText, prompt);
  return askModel(question, documents, signal, report, onText && ((text) => onText(text, 2)), prompt);
};

/** The same model, but it is down for every question with this word in it. */
export const failingFor = (askModel: AskModel, word: string): AskModel => async (question, ...rest) => {
  if (question.includes(word)) throw new Known("the model is down");
  return askModel(question, ...rest);
};

/** Real models. If a reply isn't good enough, the next attempt hears why. */
export const modelFrom = (routes: Route[]): AskModel => (question, documents, signal, report, onText, prompt = CURRENT) =>
  callModel(routes, {
    prompt: { name: "brief", version: prompt.version },
    instructions: prompt.instructions,
    repair: REPAIR,
    input: promptFor(question, documents),
    schema: SCHEMA,
    maxOutput: MAX_OUTPUT,
    timeMs: MODEL_MS,
    check: (value) => problemsIn(value, documents),
  }, signal, report, onText);

/** The steps that a real model took once. It asks for the same tools again, whatever they answer. */
export function savedSteps(file = new URL("../replies/assistant.json", import.meta.url)): NextStep {
  const { request, steps } = JSON.parse(readFileSync(file, "utf8")) as { request: string; steps: { text: string; calls: ToolCall[] }[] };
  return async (talk, _signal, report) => {
    if (talk.request !== request) throw new Known(`there are saved steps for one request only: "${request}"`);
    const step = steps[talk.steps.length] ?? { text: "", calls: [] };
    report(savedAttempt(JSON.stringify(talk), step));
    return step;
  };
}

export const stepsFrom = (routes: Route[]): NextStep => (talk, signal, report) => callStep(routes, talk, signal, report);
