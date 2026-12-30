import { DrizzleQueryError } from "drizzle-orm";

/** An error whose text we have written ourselves. Nothing from outside may go into it, because it can go into a log. */
export class Known extends Error {}

/** What a log may say about an error. */
export function reasonOf(error: unknown): string {
  if (error instanceof Known) return error.message;
  if (error instanceof DrizzleQueryError) return `the query failed (${(error.cause as { code?: string } | undefined)?.code ?? "no code"})`;
  // TODO 1: this writes the message of every error into the log, and a message can quote what a person has written.
  // Return this instead, such as "TypeError ECONNREFUSED in src/mail.ts:11":
  // - The kind of the error: error.constructor.name.
  // - Its `code`, if it has one that looks like ECONNREFUSED, ERR_INVALID_URL or 42P01. Often it's in error.cause.
  // - The first line of our own code in error.stack. The stack begins with the message, so cut that off first.
  // - "unknown error" if it isn't an Error at all.
  return error instanceof Error ? error.message : String(error);
}
