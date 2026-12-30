import { DrizzleQueryError } from "drizzle-orm";

/** An error whose text we have written ourselves. Nothing from outside may go into it, because it can go into a log. */
export class Known extends Error {}

/** ECONNREFUSED from the system, ERR_INVALID_URL from Node.js, or 42P01 from PostgreSQL. Other codes could come from outside. */
const CODE = /^(E[A-Z_]{2,30}|(ERR|UND_ERR)_[A-Z0-9_]{2,40}|(?=.*\d)[A-Z0-9]{5})$/;
/** The error that a library throws often has the real one in `cause`. */
function codeOf(error: Error): string | null {
  for (const one of [error, error.cause] as { code?: unknown }[]) if (typeof one?.code === "string" && CODE.test(one.code)) return one.code;
  return null;
}
const ROOT = new URL("../", import.meta.url).href;
/** The first line of our own code in the stack. The stack begins with the message, so cut that off first. */
function placeOf(error: Error): string | null {
  const { stack, message } = error as { stack?: unknown; message: unknown };
  if (typeof stack !== "string" || typeof message !== "string" || !stack.includes(message)) return null;
  const calls = stack.slice(stack.indexOf(message) + message.length).split("\n");
  const ours = calls.find((line) => line.includes(ROOT) && !line.includes("node_modules"));
  return /^[\w/.-]+\.tsx?:\d+/.exec(ours?.split(ROOT)[1] ?? "")?.[0] ?? null;
}

/**
 * What a log may say about an error: its kind, its code, and where it happened. Never its message, unless we have written that ourselves.
 * JSON.parse() quotes the text that it couldn't read, a failed query lists its values, and a library may repeat a whole error page.
 */
export function reasonOf(error: unknown): string {
  if (error instanceof Known) return error.message;
  if (error instanceof DrizzleQueryError) return `the query failed (${codeOf(error) ?? "no code"})`;
  if (!(error instanceof Error)) return "unknown error";
  const code = codeOf(error), place = placeOf(error);
  return `${error.constructor.name}${code ? ` ${code}` : ""}${place ? ` in ${place}` : ""}`;
}
