import { SpanKind } from "@opentelemetry/api";
import type { PromptName, Route } from "../llm/types.ts";
import { N } from "./names.ts";
import { failed, traced } from "./spans.ts";

/** One question to one model as a span, with the standard names. A second try is a second span. */
export function tracedCall<T extends { result: string; reply?: { tokensIn: number; tokensOut: number } }>(route: Route, task: { prompt?: PromptName; maxOutput: number }, call: () => Promise<T>): Promise<T> {
  // TODO 1: this makes no span, so nobody sees this call.
  // - Use traced() with the name `chat <model>` and the kind SpanKind.CLIENT. Inside, wait for call(), and return what it returns.
  // - What we know before the call goes into the attributes: N.operation ("chat"), N.provider, N.model, N.maxTokens, N.prompt and N.promptVersion.
  // - When the reply is there, use span.setAttributes() for N.outcome (the `result`), N.tokensIn and N.tokensOut. A rejected reply has cost tokens too.
  // - call() doesn't throw if the provider fails. If the result is neither "ok" nor "rejected", mark the span with failed().
  return call();
}
