/**
 * Sends the hotel's trace with the OpenTelemetry SDK to two small receivers. Only the address differs.
 * Copy this folder, then run: npm init -y && npm install @opentelemetry/api @opentelemetry/sdk-node && node send.mjs
 */
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { requests, to_spans } from "./trace.mjs";

if (process.argv[2] === "app") {
  const { NodeSDK } = await import("@opentelemetry/sdk-node");
  const { trace, context, SpanKind } = await import("@opentelemetry/api");
  const sdk = new NodeSDK({ serviceName: "support" });
  sdk.start();
  const tracer = trace.getTracer("support");
  const hotel = to_spans(requests.find((r) => r.version === "before" && r.customer === 31 && r.run === 1));
  const t0 = Date.now() - 20000, [root, ...rest] = hotel;
  const clean = (a) => Object.fromEntries(Object.entries(a).filter(([, v]) => v !== undefined));
  const parent = tracer.startSpan(root.name, { startTime: t0, attributes: clean(root.attributes) });
  const inside = trace.setSpan(context.active(), parent);
  for (const s of rest) tracer.startSpan(s.name, { startTime: t0 + s.start_ms, attributes: clean(s.attributes), kind: s.name.startsWith("chat") ? SpanKind.CLIENT : SpanKind.INTERNAL }, inside).end(t0 + s.start_ms + s.duration_ms);
  parent.end(t0 + root.duration_ms);
  await sdk.shutdown();
} else {
  const got = {};
  const servers = [4418, 4419].map((port) => createServer((req, res) => {
    const parts = [];
    req.on("data", (d) => parts.push(d)).on("end", () => { got[port] = { url: req.url, type: req.headers["content-type"], body: Buffer.concat(parts) }; res.setHeader("content-type", "application/json"); res.end("{}"); });
  }).listen(port));
  await Promise.all([4418, 4419].map((port) => new Promise((done) => spawn("node", [import.meta.filename, "app"], { stdio: "inherit", env: { ...process.env, OTEL_EXPORTER_OTLP_ENDPOINT: `http://localhost:${port}`, OTEL_EXPORTER_OTLP_PROTOCOL: "http/json", OTEL_METRICS_EXPORTER: "none", OTEL_LOGS_EXPORTER: "none" } }).on("exit", done))));
  for (const [port, { url, type, body }] of Object.entries(got)) {
    const spans = JSON.parse(body).resourceSpans.flatMap((r) => r.scopeSpans.flatMap((s) => s.spans));
    const root = spans.find((s) => !s.parentSpanId);
    const chat = spans.filter((s) => s.name.startsWith("chat"));
    const tokens = chat.reduce((t, s) => t + Number(s.attributes.find((a) => a.key === "gen_ai.usage.input_tokens").value.intValue), 0);
    console.log(port, url, type, spans.length, "spans, one trace:", new Set(spans.map((s) => s.traceId)).size === 1, "all inside the root:", spans.every((s) => s === root || s.parentSpanId === root.spanId), "tokens", tokens);
  }
  servers.forEach((s) => s.close());
}
