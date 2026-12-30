import type { Result } from "../src/brief.ts";
import type { Case } from "./cases.ts";

/** Tier 1: what code can say about a brief. It's free, and the same every time. An empty list means that code has found nothing. */
export function problemsOf({ cites }: Case, result: Result): string[] {
  // TODO 1: this finds nothing, so every brief is good. Return one line for each problem:
  // - The status is neither "done" nor "nothing found": return only `no brief: ${result.status}`. There is nothing else to check.
  // - The brief is "done", and `partial` is true: "both replies broke the contract".
  // - `cites` is empty, so the documents don't answer this question, but the brief has points: "the documents don't answer this, but it says something".
  // - For each document in `cites`, one point has to name it. If none does: `nothing from ${id}`. A brief that found nothing has no points.
  // - Something is in `dropped`: "a quote isn't in its document".
  return [];
}
