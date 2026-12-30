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
  const problems: string[] = [];
  for (const [name, { runs }] of [["old", before], ["new", after]] as const) {
    if (runs.length !== RUNS) problems.push(`the ${name} version has ${runs.length} runs instead of ${RUNS}`);
    for (const [at, run] of runs.entries()) {
      const judged = run.filter((one) => one.by !== "nobody").map((one) => one.id);
      const lost = ids.filter((id) => !judged.includes(id));
      if (lost.length > 0) problems.push(`the ${name} version, run ${at + 1}: no result for ${lost.join(", ")}`);
    }
  }
  if (before.judge !== after.judge) problems.push(`two different judges: ${before.judge} and ${after.judge}`);
  return problems;
}

/** Compares question by question, because a total can hide that some got better and others got worse. */
export function compare(before: Outcome[][], after: Outcome[][], ids: string[], lost = LOST): Comparison {
  const changes = ids.map((id): Change => {
    const bad = after.flatMap((run) => run.filter((one) => one.id === id && one.by !== null));
    return { id, before: good(before, id), after: good(after, id), problems: [...new Set(bad.flatMap((one) => one.problems))], example: bad[0]?.text ?? "" };
  });
  return {
    broke: changes.filter((one) => one.before - one.after >= lost),
    fixed: changes.filter((one) => one.after - one.before >= lost),
    fewer: changes.reduce((sum, one) => sum + one.before - one.after, 0),
  };
}

/** All ways to choose `size` of these. */
export function choose<T>(all: T[], size: number): T[][] {
  if (size === 0) return [[]];
  return all.flatMap((one, at) => choose(all.slice(at + 1), size - 1).map((rest) => [one, ...rest]));
}

type Blocked = { blocked: number; all: number };

/** Tests the gate itself: how often does it block a change that changes nothing? Splits runs of one and the same version in every possible way. */
export function falseAlarms(runs: Outcome[][], ids: string[], size: number, lost: number): Blocked {
  const splits = choose(runs, size).flatMap((before) => choose(runs.filter((one) => !before.includes(one)), size).map((after) => [before, after] as const));
  return { blocked: splits.filter(([before, after]) => compare(before, after, ids, lost).broke.length > 0).length, all: splits.length };
}

/** And how often does it block a version that is really worse? Compares every choice of old runs with every choice of new ones. */
export function caught(before: Outcome[][], after: Outcome[][], ids: string[], size: number, lost: number): Blocked {
  const news = choose(after, size), pairs = choose(before, size).flatMap((one) => news.map((other) => [one, other] as const));
  return { blocked: pairs.filter(([one, other]) => compare(one, other, ids, lost).broke.length > 0).length, all: pairs.length };
}
