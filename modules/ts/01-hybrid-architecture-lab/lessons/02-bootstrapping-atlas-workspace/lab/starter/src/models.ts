import { readFileSync } from "node:fs";
import { setTimeout } from "node:timers/promises";
import { INSTRUCTIONS, promptFor, SCHEMA, type AskModel } from "./model.ts";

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
export const slowly = (askModel: AskModel, ms: number): AskModel => async (question, documents, signal) => {
  await setTimeout(ms, undefined, { signal });
  return askModel(question, documents, signal);
};

/** A local model in Ollama. Module 2 turns this into a client for any provider. */
export function ollamaModel(model: string, url = "http://127.0.0.1:11434"): AskModel {
  return async (question, documents, signal) => {
    const response = await fetch(`${url}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      signal,
      body: JSON.stringify({
        model,
        stream: false,
        format: SCHEMA,
        options: { temperature: 0 },
        messages: [{ role: "system", content: INSTRUCTIONS }, { role: "user", content: promptFor(question, documents) }],
      }),
    });
    if (!response.ok) throw new Error(`Ollama answered ${response.status}`);
    const { message } = (await response.json()) as { message: { content: string } };
    return JSON.parse(message.content);
  };
}
