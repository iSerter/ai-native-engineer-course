import { SpanKind } from "@opentelemetry/api";
import type { PromptName, Route } from "../llm/types.ts";
import { N } from "./names.ts";
import { failed, traced } from "./spans.ts";

/** One question to one model as a span, with the standard names. A second try is a second span. */
export function tracedCall<T extends { result: string; reply?: { tokensIn: number; tokensOut: number } }>(route: Route, task: { prompt?: PromptName; maxOutput: number }, call: () => Promise<T>): Promise<T> {
  const before = { [N.operation]: "chat", [N.provider]: route.provider, [N.model]: route.model, [N.maxTokens]: task.maxOutput, [N.prompt]: task.prompt?.name, [N.promptVersion]: task.prompt?.version };
  return traced(`chat ${route.model}`, before, async (span) => {
    const outcome = await call(), { result, reply } = outcome;
    span.setAttributes({ [N.outcome]: result, [N.tokensIn]: reply?.tokensIn, [N.tokensOut]: reply?.tokensOut }); // a reply that we reject costs as much as a good one
    if (result !== "ok" && result !== "rejected") failed(span, result); // nothing was thrown, so we have to say it. A rejected reply is no error of the provider.
    return outcome;
  }, SpanKind.CLIENT);
}
