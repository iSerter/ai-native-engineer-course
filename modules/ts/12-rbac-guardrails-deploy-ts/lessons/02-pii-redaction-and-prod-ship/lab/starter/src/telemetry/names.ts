import type { Attributes } from "@opentelemetry/api";
import type { RequestRecord } from "../envelope.ts";

/**
 * Every name that a span of Atlas may use. Tools for traces understand the gen_ai names, but the standard is still in development.
 * If it renames something, only this file changes: https://github.com/open-telemetry/semantic-conventions-genai
 */
export const N = {
  operation: "gen_ai.operation.name", provider: "gen_ai.provider.name", model: "gen_ai.request.model", maxTokens: "gen_ai.request.max_tokens",
  prompt: "gen_ai.prompt.name", promptVersion: "gen_ai.prompt.version", tokensIn: "gen_ai.usage.input_tokens", tokensOut: "gen_ai.usage.output_tokens",
  workflow: "gen_ai.agent.name", tool: "gen_ai.tool.name", topK: "gen_ai.retrieval.top_k",
  error: "error.type", method: "http.request.method", route: "http.route", person: "user.id",
  // Our own names. "outcome" is a word that our code has chosen, such as "nothing found".
  cached: "atlas.cached", outcome: "atlas.outcome", request: "atlas.request.id", report: "atlas.report.id",
} as const;

/** The names of our spans. After "chat" comes a model, and nothing in a name has spaces, so a sentence never fits. */
export const NAMES = /^(POST \S+|chat \S+|execute_tool \S+|invoke_workflow \S+|retrieval|send mail)$/;

/** The end of a request or a report, in the words of our record. */
export const aboutEnd = ({ id, person, report, outcome }: Pick<RequestRecord, "id" | "person" | "report" | "outcome">): Attributes => ({
  [N.request]: id, [N.person]: person ?? undefined, [N.report]: report ?? undefined, [N.outcome]: outcome.split(":")[0], // what comes after a colon can be the message of an error
});
