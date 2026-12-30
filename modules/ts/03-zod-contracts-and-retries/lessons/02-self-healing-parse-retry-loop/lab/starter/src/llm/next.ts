import type { Route } from "./types.ts";

/** Two attempts, so that both fit into the deadline of a request. */
export const MAX_ATTEMPTS = 2;
/** All attempts together end before the deadline of a request, so that there is time left to save what is good. */
export const MODEL_MS = 8_500;
export type Tried = { route: Route; result: string };

/** These say nothing about the question. The provider couldn't answer, or not in time. */
const providerProblem = (result: string) => result.startsWith("http ") || ["no credit", "no connection", "timeout"].includes(result);

/** Which model to ask now? First a small one. After that, it depends on what went wrong. */
export function nextRoute(routes: Route[], tried: Tried[]): Route | null {
  const last = tried.at(-1);
  if (!last) return routes.find((one) => one.tier === "small") ?? null;
  // TODO 3: if the result was "rejected", we can say what was wrong. So ask the same route again, but only once.
  const left = routes.filter((one) => !tried.some(({ route }) => route === one));
  if (providerProblem(last.result)) return left.find((one) => one.provider !== last.route.provider && one.tier === last.route.tier) ?? null;
  return left.find((one) => one.tier === "large") ?? null;
}
