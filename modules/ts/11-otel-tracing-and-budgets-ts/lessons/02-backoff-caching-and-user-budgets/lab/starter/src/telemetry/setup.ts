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
  const attributes = Object.fromEntries(Object.entries(span.attributes).filter(([name]) => KNOWN.has(name)));
  const name = NAMES.test(span.name) ? span.name : "?";
  return Object.create(span, { name: { value: name }, attributes: { value: attributes }, events: { value: [] }, links: { value: [] }, status: { value: { code: span.status.code } } });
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
