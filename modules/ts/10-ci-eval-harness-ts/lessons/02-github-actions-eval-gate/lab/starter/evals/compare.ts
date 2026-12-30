import type { Outcome } from "./run.ts";

/** What `npm run evals -- --live --save=…` writes: who wrote the briefs, who judged them, and how each one did in each run. */
export type Version = { model: string; judge: string; runs: Outcome[][] };
/** One question, and in how many runs its brief was good. `example` is a new brief that isn't good. */
export type Change = { id: string; before: number; after: number; problems: string[]; example: string };
/** `fewer` says how many good briefs are lost in total. */
export type Comparison = { broke: Change[]; fixed: Change[]; fewer: number };

/** Each version runs six times. A question broke if at least five good runs are lost. We measured this rule: npm run gate:same */
export const RUNS = 6, LOST = 5;
/** A question that was good only four times can't lose five. So if many of them get worse, only the total shows it. By chance, we never lost more than 14 of 180. */
export const LOST_IN_TOTAL = 20;

const good = (runs: Outcome[][], id: string) => runs.filter((run) => run.some((one) => one.id === id && one.by === null)).length;

/** Why we can't compare these two. An eval that didn't happen finds nothing, and that must not look like a good result. */
export function missing(before: Version, after: Version, ids: string[]): string[] {
  // TODO 2: this believes everything, also an eval that never happened. Return one line for each problem, first the old version, then the new one:
  // - The number of runs isn't RUNS: "the new version has 0 runs instead of 6".
  // - In a run, a question of `ids` has no outcome, or nobody has judged it (`by` is "nobody"): "the old version, run 2: no result for a, b".
  // - The judges are different: "two different judges: small and large".
  return [];
}

/** Compares question by question, because a total can hide that some got better and others got worse. */
export function compare(before: Outcome[][], after: Outcome[][], ids: string[], lost = LOST): Comparison {
  // TODO 1: this compares nothing, so nothing ever breaks. For each question in `ids`:
  // - Count its good runs before and after, with good(). Don't compare two totals: one that got better must not pay for one that got worse.
  // - It broke if at least `lost` good runs are gone, and it's fixed if there are at least `lost` more.
  // - `problems` are all problems of this question in the new runs, each of them once. `example` is the `text` of its first new brief that isn't good, or "".
  // `fewer` is about all questions together: how many good runs are gone, minus those that are new.
  return { broke: [], fixed: [], fewer: 0 };
}

/** All ways to choose `size` of these. */
export function choose<T>(all: T[], size: number): T[][] {
  if (size === 0) return [[]];
  return all.flatMap((one, at) => choose(all.slice(at + 1), size - 1).map((rest) => [one, ...rest]));
}

type Blocked = { blocked: number; all: number };

/** Tests the gate itself: how often does it block a change that changes nothing? Splits runs of one and the same version in every possible way. */
export function falseAlarms(runs: Outcome[][], ids: string[], size: number, lost: number): Blocked {
  // TODO 3: this tests nothing. All `runs` are from one and the same version, so everything that the gate blocks here is a false alarm.
  // - choose(runs, size) gives you each possible "old version". Its "new version" is each choice of `size` runs from the rest.
  // - Compare the two. If something broke, count it in `blocked`. Count every comparison in `all`.
  return { blocked: 0, all: 0 };
}

/** And how often does it block a version that is really worse? Compares every choice of old runs with every choice of new ones. */
export function caught(before: Outcome[][], after: Outcome[][], ids: string[], size: number, lost: number): Blocked {
  const news = choose(after, size), pairs = choose(before, size).flatMap((one) => news.map((other) => [one, other] as const));
  return { blocked: pairs.filter(([one, other]) => compare(one, other, ids, lost).broke.length > 0).length, all: pairs.length };
}
