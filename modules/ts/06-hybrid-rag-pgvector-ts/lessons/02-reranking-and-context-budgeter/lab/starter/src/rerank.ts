import { readFileSync } from "node:fs";
import type { Document } from "./data.ts";
import { reasonOf } from "./errors.ts";
import { within } from "./within.ts";

/** A model that reads the question and one text together, and gives the pair a score. Higher is better. The number alone says nothing, only the order does. */
export type Score = (question: string, found: Document[]) => Promise<number[]>;

/** How many texts the model reads. It needs one run for each, so it can't read the whole library. */
export const CANDIDATES = 20;
/** The search was good enough without the model, so don't let anybody wait long for it. This works for a model behind a network call. */
export const SCORE_MS = 500;

/** Sorts what the search found once more. If the model is down or too slow, the order of the search stays. */
export async function rerank(score: Score, question: string, found: Document[], report: (problem: string) => void, waitMs = SCORE_MS): Promise<Document[]> {
  // TODO 1: `await score(question, found)` gives one number for each text, in the same order. Return the texts with the best score first.
  // - With the same score, keep the order of the search. Don't change `found` itself.
  // - The model can be down, or take longer than waitMs (see within.ts). It can also return too few numbers, or one that isn't a number.
  //   Then return `found` as it is, and call report() once, so that the log shows it. Add the reason with reasonOf(error).
  return found;
}

/** Scores that a real model, ms-marco-MiniLM-L6-v2, gave once for the questions of this lab. */
export function savedScore(): Score {
  const saved: { [question: string]: { [id: string]: number } } = JSON.parse(readFileSync(new URL("../seed/scores.json", import.meta.url), "utf8"));
  return async (question, found) => {
    if (!saved[question]) throw new Error("no saved scores for this question");
    return found.map((one) => saved[question]![one.id] ?? NaN);
  };
}

/**
 * The same model on your own computer, for any question. First run: npm install @huggingface/transformers. It loads a file of 23 MB once.
 * It runs inside this process, and no timer can fire while it works, so SCORE_MS can't stop it. For many users, put it into a process of its own.
 * It reads 512 tokens at most, so only the start of a long text counts.
 */
export async function localScore(): Promise<Score> {
  const library = "@huggingface/transformers", { AutoModelForSequenceClassification, AutoTokenizer } = await import(library), name = "Xenova/ms-marco-MiniLM-L-6-v2";
  const tokenizer = await AutoTokenizer.from_pretrained(name), model = await AutoModelForSequenceClassification.from_pretrained(name, { dtype: "q8" });
  return async (question, found) => {
    if (found.length === 0) return [];
    const { logits } = await model(tokenizer(found.map(() => question), { text_pair: found.map((one) => `${one.title}. ${one.text}`), padding: true, truncation: true }));
    return logits.tolist().map(([score]: [number]) => score);
  };
}
