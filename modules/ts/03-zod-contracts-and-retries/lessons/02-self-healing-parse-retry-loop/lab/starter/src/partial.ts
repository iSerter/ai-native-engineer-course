import { MAX_MISSING, MAX_POINTS, Point, Reading } from "./contract.ts";
import type { Document } from "./data.ts";
import { holds } from "./rules.ts";

/**
 * The points that we can already trust, from a reply that isn't complete or that broke the contract.
 * A point counts when it has arrived completely, fits the contract, and its quote is in the document.
 *
 * TODO 4: `text` starts like this and can end anywhere: {"points": [{"claim": "...", "document": "D1", "quote": "..."}, {"cla
 * - Find the end of the last complete point, cut the text there, add "]}" and use JSON.parse. If that fails, there are no points.
 *   A point ends at a "}" that is two brackets deep, after the "{" of the reply and the "[" of the list. Brackets inside a string don't count,
 *   and neither does a quotation mark behind a backslash.
 * - Then check each point: Point.safeParse, `holds`, and at most MAX_POINTS.
 */
export function finishedPoints(text: string, documents: Document[]): Point[] {
  return [];
}

/** What the model couldn't find, or null if the reply was cut off and we don't know. An empty list would say that nothing is missing. */
export function missingIn(text: string): string[] | null {
  try {
    const { missing } = JSON.parse(text);
    return Array.isArray(missing) ? missing.flatMap((one) => Reading.shape.missing.element.safeParse(one).data ?? []).slice(0, MAX_MISSING) : null;
  } catch {
    return null;
  }
}

