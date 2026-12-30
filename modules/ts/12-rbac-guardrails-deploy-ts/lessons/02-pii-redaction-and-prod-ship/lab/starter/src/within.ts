import { Known } from "./errors.ts";
/** Waits for the work, but not longer than this. */
export async function within<T>(ms: number, work: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, stop) => { timer = setTimeout(() => stop(new Known("too slow")), ms); });
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(timer);
  }
}
