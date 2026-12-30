import { readFileSync } from "node:fs";
import { setTimeout } from "node:timers/promises";
import type { NextStep } from "./assistant.ts";
import { callModel, callStep } from "./llm/call.ts";
import { MODEL_MS } from "./llm/next.ts";
import type { Route, ToolCall } from "./llm/types.ts";
import { INSTRUCTIONS, MAX_OUTPUT, promptFor, REPAIR, SCHEMA, type AskModel } from "./model.ts";
import { problemsIn } from "./rules.ts";

/** Replies that a real model gave once. Free, and the same every time. */
export function savedModel(file = new URL("../replies/briefs.json", import.meta.url)): AskModel {
  const { replies } = JSON.parse(readFileSync(file, "utf8")) as { replies: { question: string; documents: string[]; reply: unknown }[] };
  return async (question, documents) => {
    const saved = replies.find((one) => one.question === question);
    if (!saved) throw new Error(`there is no saved reply for this question. Try: ${replies.map((one) => `"${one.question}"`).join(", ")}`);
    if (documents.map((one) => one.id).join() !== saved.documents.join()) throw new Error(`the saved reply is for the documents ${saved.documents.join(", ")}, and the search found others`);
    return saved.reply;
  };
}

/** The same model on a bad day. It stops waiting when the signal says so. */
export const slowly = (askModel: AskModel, ms: number): AskModel => async (question, documents, signal, report) => {
  await setTimeout(ms, undefined, { signal });
  return askModel(question, documents, signal, report);
};

/** The same model, but it is down for every question with this word in it. */
export const failingFor = (askModel: AskModel, word: string): AskModel => async (question, ...rest) => {
  if (question.includes(word)) throw new Error("the model is down");
  return askModel(question, ...rest);
};

/** Real models. If a reply isn't good enough, the next attempt hears why. */
export const modelFrom = (routes: Route[]): AskModel => (question, documents, signal, report) =>
  callModel(routes, {
    instructions: INSTRUCTIONS,
    repair: REPAIR,
    input: promptFor(question, documents),
    schema: SCHEMA,
    maxOutput: MAX_OUTPUT,
    timeMs: MODEL_MS,
    check: (value) => problemsIn(value, documents),
  }, signal, report);

/** The steps that a real model took once. It asks for the same tools again, whatever they answer. */
export function savedSteps(file = new URL("../replies/assistant.json", import.meta.url)): NextStep {
  const { request, steps } = JSON.parse(readFileSync(file, "utf8")) as { request: string; steps: { text: string; calls: ToolCall[] }[] };
  return async (talk) => {
    if (talk.request !== request) throw new Error(`there are saved steps for one request only: "${request}"`);
    return steps[talk.steps.length] ?? { text: "", calls: [] };
  };
}

export const stepsFrom = (routes: Route[]): NextStep => (talk, signal, report) => callStep(routes, talk, signal, report);
