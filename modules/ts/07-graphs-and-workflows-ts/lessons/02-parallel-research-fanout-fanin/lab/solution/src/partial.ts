import { MAX_MISSING, MAX_POINTS, Point, Reading } from "./contract.ts";
import type { Document } from "./data.ts";
import { holds } from "./rules.ts";

/**
 * The points that we can already trust, from a reply that isn't complete or that broke the contract.
 * A point counts when it has arrived completely, fits the contract, and its quote is in the document.
 */
export function finishedPoints(text: string, documents: Document[]): Point[] {
  const points = parseFinished(text).flatMap((point) => Point.safeParse(point).data ?? []);
  return points.filter((point) => holds(point, documents)).slice(0, MAX_POINTS);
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

/** Cuts the text after the last finished point, closes the list, and parses that. */
function parseFinished(text: string): unknown[] {
  let depth = 0, inString = false, end = 0;
  for (let at = 0; at < text.length; at++) {
    const char = text[at]!;
    if (inString) {
      if (char === "\\") at++; // the next character belongs to it, as in \\"
      else if (char === '"') inString = false;
    } else if (char === '"') inString = true;
    else if (char === "{" || char === "[") depth++;
    else if (char === "}" || char === "]") {
      depth--;
      if (char === "}" && depth === 2) end = at + 1; // {"points": [ is two deep, so a point has just ended
    }
  }
  try {
    const { points } = JSON.parse(`${text.slice(0, end)}]}`);
    return Array.isArray(points) ? points : [];
  } catch {
    return [];
  }
}
