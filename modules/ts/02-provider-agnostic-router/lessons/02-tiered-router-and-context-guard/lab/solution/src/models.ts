import { readFileSync } from "node:fs";
import { setTimeout } from "node:timers/promises";
import { callModel } from "./llm/call.ts";
import type { Route } from "./llm/types.ts";
import { MAX_OUTPUT } from "./budget.ts";
import { INSTRUCTIONS, promptFor, SCHEMA, type AskModel } from "./model.ts";
import { goodEnough } from "./rules.ts";

/** Replies that a real model gave once. Free, and the same every time. */
export function savedModel(file = new URL("../replies/briefs.json", import.meta.url)): AskModel {
  const { replies, documents: known } = JSON.parse(readFileSync(file, "utf8")) as { documents: string[]; replies: { question: string; reply: unknown }[] };
  return async (question, documents) => {
    if (documents.map((one) => one.id).join() !== known.join()) throw new Error(`the saved replies are for the documents ${known.join(", ")} only`);
    const saved = replies.find((one) => one.question === question);
    if (!saved) throw new Error(`there is no saved reply for this question. Try: ${replies.map((one) => `"${one.question}"`).join(", ")}`);
    return saved.reply;
  };
}

/** The same model on a bad day. It stops waiting when the signal says so. */
export const slowly = (askModel: AskModel, ms: number): AskModel => async (question, documents, signal, report) => {
  await setTimeout(ms, undefined, { signal });
  return askModel(question, documents, signal, report);
};

/** Real models: a small one first, and a larger one if the reply isn't good enough. */
export const modelFrom = (routes: Route[]): AskModel => (question, documents, signal, report) =>
  callModel(routes, {
    instructions: INSTRUCTIONS,
    input: promptFor(question, documents),
    schema: SCHEMA,
    maxOutput: MAX_OUTPUT,
    accept: (value) => goodEnough(value, documents),
  }, signal, report);
