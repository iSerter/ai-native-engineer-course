import { readFileSync } from "node:fs";
import { setTimeout } from "node:timers/promises";
import { createBrief, type Result } from "../src/brief.ts";
import { Envelope } from "../src/envelope.ts";
import { libraryOf } from "../src/library.ts";
import { NoUsableReply } from "../src/llm/call.ts";
import { providerProblem } from "../src/llm/next.ts";
import type { AskModel } from "../src/model.ts";
import { problemsIn } from "../src/rules.ts";
import { noLimit } from "../src/limit.ts";
import { asker, documentWith, type Case } from "./cases.ts";
import { problemsOf } from "./checks.ts";
import { tooMuch, type Judge } from "./judge.ts";

/** How one brief did. `by` says who stopped it. "nobody" means that a provider didn't answer, so we know nothing about this brief. */
export type Outcome = { id: string; by: "code" | "judge" | "nobody" | null; problems: string[]; text: string };

/** Makes the brief with the code of the app, and not with a copy of it. So a retry, a check or a rule that we change is tested too. Returns null if no provider answered. */
export async function briefFor(one: Case, askModel: AskModel): Promise<Result | null> {
  const envelope = new Envelope(20_000, () => {}), limit = noLimit; // and no cache, because an eval wants a new reply each time
  try {
    const result = await createBrief({ library: libraryOf(one.documents.map(documentWith)), limit, askModel, window: 20_000, today: () => "" }, envelope, asker, one.question);
    const noAnswer = result.status === "stopped" || (result.status === "failed" && envelope.attempts.some((attempt) => providerProblem(attempt.result)));
    return noAnswer ? null : result;
  } finally {
    envelope.end("");
  }
}

/** Code first. The judge costs money, so it reads only what code has let through. */
export async function evaluate(one: Case, askModel: AskModel, judge: Judge): Promise<Outcome> {
  const result = await briefFor(one, askModel);
  if (!result) return { id: one.id, by: "nobody", problems: ["no provider answered"], text: "" };
  const problems = problemsOf(one, result), text = result.status === "done" ? result.text : result.status;
  if (problems.length > 0) return { id: one.id, by: "code", problems, text };
  for (const { document, claim } of result.status === "done" ? result.points : []) {
    const sentence = `${claim}.`, votes = await judge({ question: one.question, document, sentence }).catch(() => null);
    if (!votes) return { id: one.id, by: "nobody", problems: ["the judge didn't answer"], text };
    const words = tooMuch(sentence, votes);
    if (words !== null) problems.push(`says too much ("${words}"): ${sentence.slice(0, -1)} [${document}]`);
  }
  return { id: one.id, by: problems.length > 0 ? "judge" : null, problems, text };
}

/** Asks again if nobody answered. One comparison makes about 2,000 calls, so a few of them will fail, and that says nothing about the prompt. */
export async function patiently(work: () => Promise<Outcome>, waits = [2_000, 10_000]): Promise<Outcome> {
  let outcome = await work();
  for (const ms of waits) {
    if (outcome.by !== "nobody") break;
    await setTimeout(ms * (1 + Math.random())); // not all at the same moment
    outcome = await work();
  }
  return outcome;
}

/** Does all the work, but never more than `atOnce` at the same time, or a provider says "too fast". */
export async function inTurns<T, R>(all: T[], work: (one: T) => Promise<R>, atOnce = 4): Promise<R[]> {
  const results: R[] = [], queue = all.entries();
  await Promise.all(Array.from({ length: atOnce }, async () => { for (const [at, one] of queue) results[at] = await work(one); }));
  return results;
}

/** What a real model replied, for each run. Each run has one reply, or two if the app rejected the first one. */
export type Saved = { model: string; cases: { id: string; runs: unknown[][] }[] };
export const savedReplies = (name = "replies"): Saved => JSON.parse(readFileSync(new URL(`saved/${name}.json`, import.meta.url), "utf8"));
export const replay = (replies: unknown[]): AskModel => async (_question, documents) => {
  const good = replies.find((reply) => problemsIn(reply, documents).length === 0);
  if (!good) throw new NoUsableReply(replies.map((reply) => JSON.stringify(reply)));
  return good;
};
