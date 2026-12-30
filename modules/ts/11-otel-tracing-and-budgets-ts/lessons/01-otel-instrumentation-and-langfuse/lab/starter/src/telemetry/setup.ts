import { context, propagation, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { W3CTraceContextPropagator } from "@opentelemetry/core";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { BatchSpanProcessor, type ReadableSpan, type SpanExporter, type SpanProcessor, TracerProvider } from "@opentelemetry/sdk-trace";
import { N, NAMES } from "./names.ts";

const KNOWN = new Set<string>(Object.values(N));
/**
 * The last door before a span leaves Atlas. Only names from names.ts go through, so a text that somebody adds by mistake stays here.
 * Error messages, events and links are removed too, because libraries like to put texts into them.
 */
export function withoutTexts(span: ReadableSpan): ReadableSpan {
  // TODO 3: this lets everything through, also a question that somebody has put into a span while they were looking for a bug.
  // - Keep only the attributes whose names are in KNOWN.
  // - Leave out all `events` and `links`, and the message of the `status`. Keep its code.
  // - A name that doesn't fit NAMES becomes "?".
  // - Don't change `span` itself, because others may still read it. Object.create(span, { ... }) makes a copy that differs only in what you say.
  return span;
}
export const guarded = (exporter: SpanExporter): SpanExporter => ({
  export: (spans, done) => exporter.export(spans.map(withoutTexts), done),
  shutdown: () => exporter.shutdown(),
  forceFlush: async () => exporter.forceFlush?.(),
});

/** Call this once, when the process starts. The result ends it, and sends what is still waiting. */
export function startTelemetry(processor: SpanProcessor): () => Promise<void> {
  const provider = new TracerProvider({ resource: resourceFromAttributes({ "service.name": "atlas-workspace" }), spanProcessors: [processor] });
  trace.setGlobalTracerProvider(provider);
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable()); // knows which span an `await` belongs to
  propagation.setGlobalPropagator(new W3CTraceContextPropagator());
  return () => provider.shutdown();
}
/** Sends spans in batches to OTEL_EXPORTER_OTLP_ENDPOINT. If nobody answers there, Atlas goes on without them. */
export const toCollector = (): SpanProcessor => new BatchSpanProcessor({ exporter: guarded(new OTLPTraceExporter()) });
