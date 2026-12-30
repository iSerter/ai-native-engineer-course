import { Known } from "./errors.ts";
import { readFileSync } from "node:fs";
import { DIMENSIONS } from "./db/schema.ts";

/** Turns a question into numbers that stand for its meaning, or returns null if it can't. The search goes on without it. */
export type Embed = (question: string) => Promise<number[] | null>;

/** Each number was saved in one byte. */
export function unpack(saved: string): number[] {
  const bytes = Buffer.from(saved, "base64"), numbers = Array.from(new Int8Array(bytes.buffer, bytes.byteOffset, bytes.length), (one) => one / 254);
  if (numbers.length !== DIMENSIONS) throw new Known(`a vector with ${numbers.length} numbers, not ${DIMENSIONS}`);
  return numbers;
}
type Saved = { documents: { [id: string]: string }; questions: { [question: string]: string } };
export const savedVectors = (): Saved => JSON.parse(readFileSync(new URL("../seed/vectors.json", import.meta.url), "utf8"));

/** Vectors that a real model, bge-small-en-v1.5, made once for the questions of this lab. */
export function savedEmbed(): Embed {
  const { questions } = savedVectors();
  return async (question) => (questions[question] ? unpack(questions[question]) : null);
}

/**
 * The same model on your own computer, for any question. First run: npm install @huggingface/transformers. It loads a file of 34 MB once.
 * The documents and the questions must come from the same model, or the distances mean nothing.
 */
export async function localEmbed(): Promise<Embed> {
  const library = "@huggingface/transformers", { pipeline } = await import(library);
  const model = await pipeline("feature-extraction", "Xenova/bge-small-en-v1.5", { dtype: "q8" });
  // The makers of the model recommend this line in front of a question.
  return async (question) => (await model(`Represent this sentence for searching relevant passages: ${question}`, { pooling: "cls", normalize: true })).tolist()[0];
}
