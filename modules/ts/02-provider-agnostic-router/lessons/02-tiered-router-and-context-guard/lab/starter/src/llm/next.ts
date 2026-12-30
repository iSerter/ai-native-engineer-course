import type { Route } from "./types.ts";

/** Two attempts, so that both fit into the deadline of a request. */
export const MAX_ATTEMPTS = 2;
export type Tried = { route: Route; result: string };

/**
 * TODO 4: which model to ask now?
 * - Nothing tried yet: a small one.
 * - The provider had a problem ("http …", "no credit", "no connection" or "timeout"): the same tier of another provider.
 * - The reply was the problem (everything else): a large one.
 * Never the same route twice, and null if there is none left.
 */
export function nextRoute(routes: Route[], tried: Tried[]): Route | null {
  return routes[tried.length] ?? null;
}
