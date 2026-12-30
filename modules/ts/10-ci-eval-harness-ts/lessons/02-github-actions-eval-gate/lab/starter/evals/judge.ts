import { readFileSync } from "node:fs";
import * as z from "zod";
import { says } from "../src/draft.ts";
import { callModel } from "../src/llm/call.ts";
import { MODEL_MS } from "../src/llm/next.ts";
import type { Route } from "../src/llm/types.ts";
import { REPAIR } from "../src/model.ts";
import { problemsOf } from "../src/rules.ts";
import { schemaFor } from "../src/schema.ts";
import { documentWith } from "./cases.ts";

/** Tier 2: one question about one sentence. The judge sees the question, the sentence and its document, and nothing else. */
export const Vote = z.object({
  words: z.string().describe("the words of the sentence that say more than the document, or an empty text"),
  answer: z.enum(["yes", "no"]).describe("yes if the document says everything that the sentence says"),
});
export type Vote = z.infer<typeof Vote>;
export type Sentence = { question: string; document: string; sentence: string };
/** Asks the judge several times about the same sentence. */
export type Judge = (one: Sentence) => Promise<Vote[]>;

export const VOTES = 3;

/**
 * Does the sentence say too much? Returns the words that do, or null.
 * One no can be chance. So every vote has to be a no, and each one has to name words that are really in the sentence.
 */
export function tooMuch(sentence: string, votes: Vote[]): string | null {
  if (votes.length !== VOTES) throw new Error(`${votes.length} votes instead of ${VOTES}`);
  return votes.every(({ answer, words }) => answer === "no" && says(sentence, words)) ? votes[0]!.words : null;
}

const JUDGE = { instructions: readFileSync(new URL("../prompts/judge.md", import.meta.url), "utf8").trim(), repair: REPAIR, schema: schemaFor(Vote), maxOutput: 600 };
export const judgeInput = ({ question, document, sentence }: Sentence) => {
  const { title, text } = documentWith(document);
  return JSON.stringify({ question, document: { title, text }, sentence });
};
/** The judge must not change together with the app. So a pull request that tries another model for the app names the judge in JUDGE_MODEL. */
export const judgeRoute = (routes: Route[], env: { [name: string]: string | undefined }): Route => ({ ...routes[0]!, model: env.JUDGE_MODEL || routes[0]!.model });

/** A real judge. It is always the same model, because another one could be stricter. If a vote doesn't come, this throws. */
export const judgeFrom = (route: Route): Judge => (one) =>
  Promise.all(Array.from({ length: VOTES }, async () => {
    const task = { ...JUDGE, input: judgeInput(one), timeMs: MODEL_MS, check: (value: unknown) => problemsOf(Vote.safeParse(value).error) };
    return Vote.parse(await callModel([route], task, new AbortController().signal, () => {}));
  }));

/** What a real judge answered once. */
export function savedJudge(): Judge {
  const { sentences } = JSON.parse(readFileSync(new URL("saved/votes.json", import.meta.url), "utf8")) as { sentences: (Sentence & { votes: Vote[] })[] };
  const key = ({ question, document, sentence }: Sentence) => JSON.stringify([question, document, sentence]), votes = new Map(sentences.map((one) => [key(one), one.votes]));
  return async (one) => {
    const saved = votes.get(key(one));
    if (!saved) throw new Error(`there are no saved votes for "${one.sentence}"`);
    return saved;
  };
}
