/** How often we wait during one question. After that, we ask another provider. */
export const MAX_PAUSES = 2;
/** After the pause, a model still needs this much time to answer. */
export const ANSWER_MS = 3_000;

/** How long the provider wants us to wait, in milliseconds. Null if it doesn't say, and Infinity if we shouldn't ask again. OpenAI also sends the more exact `retry-after-ms`. */
export function waitIn(headers: Headers): number | null {
  const exact = headers.get("retry-after-ms"), wish = headers.get("retry-after"), isNumber = /^\d+(\.\d+)?$/;
  if (headers.get("x-should-retry") === "false") return Infinity;
  if (exact && isNumber.test(exact)) return Number(exact);
  if (!wish) return null;
  if (isNumber.test(wish)) return Number(wish) * 1000;
  const ms = Date.parse(wish) - Date.now(); // the standard also allows a date
  return Number.isNaN(ms) ? null : Math.max(0, ms);
}

/**
 * A 429 says that we were too fast. How long do we wait before we ask the same model again? Null means: don't wait, ask another provider.
 * `nth` is 1 for the first pause, and `leftMs` is the time that this question still has.
 */
export function pauseFor(result: string, waitMs: number | null, nth: number, leftMs: number): number | null {
  if (result !== "http 429" || nth > MAX_PAUSES) return null;
  const spread = 1_000 * 2 ** (nth - 1); // the second time, one second was not enough
  // Everybody who was refused in this moment has been told the same number. Without a random part, they all come back together.
  const pause = (waitMs ?? spread) + Math.random() * spread;
  return pause + ANSWER_MS <= leftMs ? pause : null;
}
