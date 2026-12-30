import { context, propagation, ROOT_CONTEXT, type Attributes, type Span, SpanKind, SpanStatusCode, trace } from "@opentelemetry/api";
import { N } from "./names.ts";

/**
 * Does the work inside a span. Whatever starts a span in there, also after an `await`, becomes its child.
 * If nobody has called startTelemetry(), all this does nothing.
 */
export function traced<T>(name: string, attributes: Attributes, work: (span: Span) => Promise<T>, kind = SpanKind.INTERNAL): Promise<T> {
  return trace.getTracer("atlas").startActiveSpan(name, { attributes, kind }, async (span) => {
    try {
      return await work(span);
    } catch (error) {
      // Not span.recordException(): it would copy the message, and a message can repeat what somebody has written.
      failed(span, error instanceof Error ? error.name : "unknown");
      throw error;
    } finally {
      span.end(); // a span that never ends is never sent
    }
  });
}
export function failed(span: Span, type: string) {
  span.setAttribute(N.error, type);
  span.setStatus({ code: SpanStatusCode.ERROR });
}

/** Where we are in the trace, as a text that can wait in the database. Null without telemetry. */
export function whereWeAre(): string | null {
  const carrier: { traceparent?: string } = {};
  propagation.inject(context.active(), carrier);
  return carrier.traceparent ?? null;
}
/** Does the work as if it had been called at that place, also hours later and in another process. */
export const continueAt = <T>(place: string | null, work: () => T): T => context.with(place ? propagation.extract(ROOT_CONTEXT, { traceparent: place }) : ROOT_CONTEXT, work);
