import type { ReadableSpan } from "@opentelemetry/sdk-trace";
import { N } from "../src/telemetry/names.ts";

const ms = ([seconds, nanos]: readonly [number, number]) => seconds * 1000 + nanos / 1e6;
const WIDTH = 30;

/** Draws traces as text: each span under its parent, with a bar for when it ran. */
export function treeOf(spans: ReadableSpan[]): string {
  const traces = Map.groupBy(spans.toSorted((a, b) => ms(a.startTime) - ms(b.startTime)), (span) => span.spanContext().traceId);
  return [...traces].map(([id, all]) => {
    const first = Math.min(...all.map((one) => ms(one.startTime))), whole = Math.max(...all.map((one) => ms(one.endTime))) - first || 1;
    const lines = (parent: string | undefined, depth: number): string[] => all.filter((one) => one.parentSpanContext?.spanId === parent || (parent === undefined && !all.some((other) => other.spanContext().spanId === one.parentSpanContext?.spanId))).flatMap((span) => {
      const from = Math.round(((ms(span.startTime) - first) / whole) * WIDTH), long = Math.max(1, Math.round((ms(span.duration) / whole) * WIDTH)), a = span.attributes;
      const facts = [a[N.prompt], a[N.tokensIn] !== undefined && `${a[N.tokensIn]}+${a[N.tokensOut]} tokens`, a[N.outcome] !== "ok" && a[N.outcome]].filter(Boolean).join(", ");
      const bar = `${" ".repeat(Math.min(from, WIDTH - 1))}${"█".repeat(Math.min(long, WIDTH - Math.min(from, WIDTH - 1)))}`;
      return [`${bar.padEnd(WIDTH)} ${(ms(span.duration) / 1000).toFixed(1).padStart(5)} s  ${"  ".repeat(depth)}${span.name}${facts ? `  (${facts})` : ""}`, ...lines(span.spanContext().spanId, depth + 1)];
    });
    return `trace ${id}\n${lines(undefined, 0).join("\n")}`;
  }).join("\n\n");
}
