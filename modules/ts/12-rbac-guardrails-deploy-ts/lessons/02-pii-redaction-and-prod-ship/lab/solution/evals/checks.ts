import type { Result } from "../src/brief.ts";
import type { Case } from "./cases.ts";

/** Tier 1: what code can say about a brief. It's free, and the same every time. An empty list means that code has found nothing. */
export function problemsOf({ cites }: Case, result: Result): string[] {
  if (result.status !== "done" && result.status !== "nothing found") return [`no brief: ${result.status}`];
  const points = result.status === "done" ? result.points : [], problems: string[] = [];
  if (result.status === "done" && result.partial) problems.push("both replies broke the contract");
  if (cites.length === 0 && points.length > 0) problems.push("the documents don't answer this, but it says something");
  for (const id of cites) if (!points.some((point) => point.document === id)) problems.push(`nothing from ${id}`);
  if (result.dropped.length > 0) problems.push("a quote isn't in its document");
  return problems;
}
