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
  for (const label of labels) {
    const words = tooMuch(label.sentence, await judge(label)), side = label.right === "no" ? trust.bad : trust.good;
    side.all++;
    if (words !== null) side.stopped++;
    if ((words !== null) !== (label.right === "no")) trust.disagree.push({ ...label, words });
  }
  return trust;
}
