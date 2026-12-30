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
  // TODO 2: this forgets where we are, so the worker starts a new trace that belongs to nothing.
  // propagation.inject(context.active(), carrier) writes our place into an object, as `traceparent`. Return that text, or null if there is none.
  return null;
}
/** Does the work as if it had been called at that place, also hours later and in another process. */
export function continueAt<T>(place: string | null, work: () => T): T {
  // TODO 2: this ignores the place. propagation.extract(ROOT_CONTEXT, { traceparent }) reads such a text again, and gives you a context.
  // Then context.with(thatContext, work) does the work there. Without a place, use ROOT_CONTEXT: then the work gets a trace of its own.
  return work();
}
