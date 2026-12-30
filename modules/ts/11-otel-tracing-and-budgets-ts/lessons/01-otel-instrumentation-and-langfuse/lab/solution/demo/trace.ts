/**
 * Writes one report with a real server, a real queue and a real worker, and prints its traces. Run: npm run trace
 * The model is a small server that plays the replies from replies/traced.json, as fast as the real model was.
 * With OTEL_EXPORTER_OTLP_ENDPOINT, the spans also go to your collector.
 */
import { createHash } from "node:crypto";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";
import { InMemorySpanExporter, SimpleSpanProcessor, type SpanProcessor } from "@opentelemetry/sdk-trace";
import { openDatabase } from "../src/db/open.ts";
import { savedEmbed } from "../src/embed.ts";
import { libraryIn } from "../src/library.ts";
import type { Route } from "../src/llm/types.ts";
import { modelFrom } from "../src/models.ts";
import { reportersFrom } from "../src/report-models.ts";
import { Reports } from "../src/reports.ts";
import { savedScore } from "../src/rerank.ts";
import { DailyLimit } from "../src/rules.ts";
import { fillLibrary } from "../src/seed.ts";
import { createApp } from "../src/server.ts";
import { guarded, startTelemetry, toCollector } from "../src/telemetry/setup.ts";
import { work } from "../src/worker.ts";
import { treeOf } from "./tree.ts";

const REQUEST = "Write a review of November: late parcels, returned lamps, and what customers wish for.";
type Call = { asked: string; ms: number; tokensIn: number; tokensOut: number; reply: unknown };
const { model, calls } = JSON.parse(readFileSync(new URL("../replies/traced.json", import.meta.url), "utf8")) as { model: string; calls: Call[] };
const provider = http.createServer(async (request, response) => {
  let body = "";
  for await (const part of request) body += part;
  const asked = createHash("sha256").update(JSON.parse(body).messages[0].content).digest("hex").slice(0, 12), at = calls.findIndex((one) => one.asked === asked);
  if (at < 0) return void response.writeHead(500).end("{}");
  const [call] = calls.splice(at, 1) as [Call]; // the second try has the same input, and gets the next reply
  await sleep(call.ms);
  response.end(JSON.stringify({ content: [{ type: "text", text: JSON.stringify(call.reply) }], stop_reason: "end_turn", usage: { input_tokens: call.tokensIn, output_tokens: call.tokensOut } }));
}).listen(0, "127.0.0.1");
await once(provider, "listening");
const addressOf = (server: http.Server) => `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

const here = new InMemorySpanExporter(), collector = process.env.OTEL_EXPORTER_OTLP_ENDPOINT ? toCollector() : null, printer = new SimpleSpanProcessor({ exporter: guarded(here) });
const both: SpanProcessor = {
  onStart() {}, onEnd(span) { printer.onEnd(span); collector?.onEnd(span); },
  forceFlush: async () => { await collector?.forceFlush(); }, shutdown: async () => { await collector?.shutdown(); },
};
const endTelemetry = startTelemetry(both);

const { db, steps, close } = await openDatabase(), reports = new Reports(db, steps);
await fillLibrary(db);
const routes: Route[] = [{ provider: "anthropic", model, tier: "small", window: 20_000, url: addressOf(provider), key: "none", timeoutMs: 4_200 }];
const deps = { library: libraryIn(db, savedEmbed(), savedScore()), limit: new DailyLimit(), window: 20_000, today: () => "2026-12-30", reports, sendMail: async () => {}, askModel: modelFrom(routes), ...reportersFrom(routes) };
const atlas = createApp(deps as unknown as Parameters<typeof createApp>[0], () => {}).listen(0, "127.0.0.1"), stop = new AbortController();
await once(atlas, "listening");
const working = work(deps, () => {}, stop.signal, { pollMs: 100 });

const mia = { authorization: "Bearer demo-mia", "content-type": "application/json" };
const ask = async (path: string, body?: object) => (await fetch(addressOf(atlas) + path, { headers: mia, ...(body && { method: "POST", body: JSON.stringify(body) }) })).json() as Promise<any>;
const until = async (id: string, status: string) => { for (;;) { const now = await ask(`/reports/${id}`); if (now.status === status) return now; if (now.status === "failed") throw new Error("the report failed"); await sleep(100); } };
console.log("Writing a report. This takes about 10 seconds.\n");
const { id } = await ask("/reports", { question: REQUEST, to: "omar" });
const { asks } = await until(id, "waiting");
await ask(`/reports/${id}/answer`, { question: asks.id, answer: "send" });
await until(id, "done");
stop.abort();
await working;
await endTelemetry();
console.log(treeOf(here.getFinishedSpans()));
if (collector) console.log(`\nThe same spans are at ${process.env.OTEL_EXPORTER_OTLP_ENDPOINT} now.`);
atlas.close();
provider.close();
await close();
