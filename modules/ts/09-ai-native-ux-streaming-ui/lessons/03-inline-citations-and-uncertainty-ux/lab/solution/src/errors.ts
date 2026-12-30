import { DrizzleQueryError } from "drizzle-orm";

/**
 * What may go into a log. The message of a failed query contains all its values, and one of them can be a question or somebody's token.
 * So for a query we keep only PostgreSQL's code for the problem.
 */
export function reasonOf(error: unknown): string {
  if (error instanceof DrizzleQueryError) return `the query failed (${(error.cause as { code?: string } | undefined)?.code ?? "no code"})`;
  return error instanceof Error ? error.message : String(error);
}
