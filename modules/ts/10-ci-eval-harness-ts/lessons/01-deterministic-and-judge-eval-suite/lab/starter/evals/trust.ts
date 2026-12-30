import type { Label } from "./cases.ts";
import { tooMuch, type Judge } from "./judge.ts";

export type Trust = {
  /** Sentences that say too much. */
  bad: { all: number; stopped: number };
  /** Sentences that are fine. The judge should stop none of them. */
  good: { all: number; stopped: number };
  /** Where the judge and the people disagree. Read these: sometimes the people are wrong. */
  disagree: (Label & { words: string | null })[];
};

/** Compares the judge with people who have read the same sentences. */
export async function testJudge(labels: Label[], judge: Judge): Promise<Trust> {
  const trust: Trust = { bad: { all: 0, stopped: 0 }, good: { all: 0, stopped: 0 }, disagree: [] };
  // TODO 3: count what the judge gets right and wrong. For each label:
  // - Ask `judge(label)`, and give the sentence and the votes to tooMuch(). The judge has stopped the sentence if the result isn't null.
  // - `right` is "no" if people say that the sentence is bad. Count it in `trust.bad` then, and in `trust.good` if not: `all` always, `stopped` if the judge stopped it.
  // - If the judge and the people disagree, add { ...label, words } to `disagree`. `words` is the result of tooMuch().
  return trust;
}
