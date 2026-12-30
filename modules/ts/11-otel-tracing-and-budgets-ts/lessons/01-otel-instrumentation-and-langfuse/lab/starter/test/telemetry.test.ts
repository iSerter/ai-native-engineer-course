/** What our spans say, how they hang together, and what they must never say. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, afterEach, beforeEach, test } from "node:test";
import { context, ROOT_CONTEXT, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { InMemorySpanExporter, type ReadableSpan, SimpleSpanProcessor } from "@opentelemetry/sdk-trace";
import { documents, people } from "../src/data.ts";
import { openDatabase } from "../src/db/open.ts";
import { libraryOf } from "../src/library.ts";
import { callModel, callStep } from "../src/llm/call.ts";
import type { Route, Task } from "../src/llm/types.ts";
import { modelFrom } from "../src/models.ts";
import { reportersFrom } from "../src/report-models.ts";
import { Reports } from "../src/reports.ts";
import { DailyLimit } from "../src/rules.ts";
import { createApp } from "../src/server.ts";
import { N } from "../src/telemetry/names.ts";
import { guarded, startTelemetry, toCollector, withoutTexts } from "../src/telemetry/setup.ts";
import { continueAt, traced, whereWeAre } from "../src/telemetry/spans.ts";
import { ToolProblem } from "../src/tools/registry.ts";
import { workspace } from "../src/tools/workspace.ts";
import { work } from "../src/worker.ts";

const memory = new InMemorySpanExporter(); // without the last door, so that we see what our code really puts into a span
startTelemetry(new SimpleSpanProcessor({ exporter: memory }));
const realFetch = globalThis.fetch;
beforeEach(() => memory.reset());
afterEach(() => { globalThis.fetch = realFetch; });
const spans = (name?: string) => memory.getFinishedSpans().filter((one) => !name || one.name === name);
const parentOf = (span: ReadableSpan) => memory.getFinishedSpans().find((one) => one.spanContext().spanId === span.parentSpanContext?.spanId)?.name ?? null;

const route: Route = { provider: "anthropic", model: "small", tier: "small", window: 20_000, url: "http://model.test", key: "secret-key", timeoutMs: 1000 };
const task: Task = { prompt: { name: "brief", version: "v1" }, instructions: "Secret instructions", repair: "Wrong:", input: "Secret question", schema: {}, maxOutput: 800, timeMs: 1000, check: (value) => (value === "good" ? [] : ["secret problem"]) };
const usage = { input_tokens: 2, cache_read_input_tokens: 30, cache_creation_input_tokens: 400, output_tokens: 7 };
const says = (...replies: unknown[]) => { globalThis.fetch = (async () => { const next = replies.shift(); return typeof next === "number" ? new Response("secret error", { status: next }) : Response.json({ content: [{ type: "text", text: JSON.stringify(next) }], stop_reason: "end_turn", usage }); }) as typeof fetch; };
const signal = new AbortController().signal;

test("TODO 1: a model call is a span with the standard names, and all input tokens", async () => {
  says("good");
  await callModel([route], task, signal, () => {});
  const [span] = spans();
  assert.deepEqual([span!.name, span!.kind], ["chat small", SpanKind.CLIENT]);
  assert.deepEqual(span!.attributes, { "gen_ai.operation.name": "chat", "gen_ai.provider.name": "anthropic", "gen_ai.request.model": "small", "gen_ai.request.max_tokens": 800, "gen_ai.prompt.name": "brief", "gen_ai.prompt.version": "v1", "gen_ai.usage.input_tokens": 432, "gen_ai.usage.output_tokens": 7, "atlas.outcome": "ok" });
  assert.equal(span!.status.code, SpanStatusCode.UNSET);
});
test("TODO 1: a rejected reply has cost tokens too, but it's no error of the provider", async () => {
  says("bad", "good");
  await callModel([route], task, signal, () => {});
  assert.deepEqual(spans("chat small").map(({ attributes: a, status }) => [a[N.outcome], a[N.tokensIn], a[N.error], status.code]), [["rejected", 432, undefined, SpanStatusCode.UNSET], ["ok", 432, undefined, SpanStatusCode.UNSET]]);
});
test("TODO 1: a call that failed is marked, although nothing was thrown", async () => {
  says(529);
  await assert.rejects(callModel([route], task, signal, () => {}));
  const [span] = spans("chat small");
  assert.deepEqual([span!.attributes[N.error], span!.attributes[N.outcome], span!.status, span!.attributes[N.tokensIn]], ["http 529", "http 529", { code: SpanStatusCode.ERROR }, undefined]);
});
test("TODO 1: the steps of a conversation with tools too", async () => {
  says("text");
  await callStep([route], { prompt: { name: "assistant", version: "v2" }, instructions: "", request: "Secret", tools: [], steps: [], maxOutput: 5 }, signal, () => {});
  assert.deepEqual(spans("chat small").map((one) => [one.attributes[N.prompt], one.attributes[N.outcome]]), [["assistant", "ok"]]);
});

test("whatever starts inside a span becomes its child, also after an await and side by side", async () => {
  const child = (name: string) => traced(name, {}, async () => { await new Promise((go) => setTimeout(go, 5)); await traced(`${name}.1`, {}, async () => {}); });
  await traced("parent", {}, () => Promise.all([child("a"), child("b")]));
  assert.deepEqual(spans().map((one) => [one.name, parentOf(one)]).sort(), [["a", "parent"], ["a.1", "a"], ["b", "parent"], ["b.1", "b"], ["parent", null]]);
});
test("an error ends the span, and its message stays out", async () => {
  await assert.rejects(traced("broken", {}, async () => { throw new TypeError("Mia's secret question"); }), /Mia's secret/);
  const [span] = spans("broken");
  assert.deepEqual([span!.attributes, span!.status, span!.events], [{ [N.error]: "TypeError" }, { code: SpanStatusCode.ERROR }, []]);
});

test("TODO 2: the place in a trace is a short text, and null outside of a trace", async () => {
  assert.equal(context.with(ROOT_CONTEXT, whereWeAre), null);
  await traced("request", {}, async (span) => assert.equal(whereWeAre(), `00-${span.spanContext().traceId}-${span.spanContext().spanId}-01`));
});
test("TODO 2: work goes on at that place, also if another trace is running here", async () => {
  let place: string | null = null;
  await traced("request", {}, async () => { place = whereWeAre(); });
  await traced("other", {}, () => continueAt(place, () => traced("job", {}, async () => {})));
  assert.equal(parentOf(spans("job")[0]!), "request");
  assert.equal(spans("job")[0]!.spanContext().traceId, spans("request")[0]!.spanContext().traceId);
});
test("TODO 2: without a place, or with nonsense in it, the work gets a trace of its own", async () => {
  for (const place of [null, "nonsense"]) await traced("other", {}, () => continueAt(place, () => traced("job", {}, async () => {})));
  assert.deepEqual(spans("job").map(parentOf), [null, null]);
});

test("TODO 3: only names that we know leave Atlas", async () => {
  await traced("chat small", { [N.model]: "small", question: "Secret question", "gen_ai.input.messages": "Secret prompt" }, async (span) => {
    span.recordException(new Error("Secret message"));
    span.setStatus({ code: SpanStatusCode.ERROR, message: "Secret message" });
  });
  const [span] = spans(), clean = withoutTexts(span!);
  assert.deepEqual([clean.attributes, clean.events, clean.status], [{ [N.model]: "small" }, [], { code: SpanStatusCode.ERROR }]);
  assert.deepEqual([clean.name, clean.startTime, clean.duration, clean.spanContext()], [span!.name, span!.startTime, span!.duration, span!.spanContext()]);
  assert.equal(span!.attributes.question, "Secret question", "the span itself isn't changed, because others may still read it");
});

test("TODO 3: a sentence is no name for a span, and links stay here too", async () => {
  await traced("chat small", {}, async (span) => { span.addLink({ context: span.spanContext(), attributes: { question: "Secret question" } }); });
  await traced("chat Mia's secret question", {}, async () => {});
  assert.deepEqual(spans().map(withoutTexts).map((one) => [one.name, one.links]), [["chat small", []], ["?", []]]);
  await Promise.all(["POST /reports/{id}/answer", "POST ?", "chat gemma4:12b-it-qat", "execute_tool ?", "invoke_workflow report", "retrieval", "send mail"].map((name) => traced(name, {}, async () => {})));
  assert(spans().slice(2).map(withoutTexts).every((one) => one.name !== "?"));
});

test("a tool that didn't work is marked, and a name that the model has made up isn't used", async () => {
  const session = { person: people[0]!, library: libraryOf(documents), keep: () => { throw new ToolProblem("full"); }, signal, tasks: async () => [] } as unknown as Parameters<typeof workspace.run>[1];
  await workspace.run({ id: "1", name: "delete Mia's secret", args: {} }, session, () => {});
  const [span] = spans();
  assert.deepEqual([span!.name, span!.attributes[N.tool], span!.attributes[N.error]], ["execute_tool ?", "?", "unknown tool"]);
});

type Call = { asked: string; tokensIn: number; tokensOut: number; reply: unknown };
const REQUEST = "Write a review of November: late parcels, returned lamps, and what customers wish for.";
test("TODO 2: a whole report is one trace, and nothing in it is a text of a person, a document or a model", async () => {
  const { calls } = JSON.parse(readFileSync(new URL("../replies/traced.json", import.meta.url), "utf8")) as { calls: Call[] };
  const { db, steps, close } = await openDatabase(), { fillLibrary } = await import("../src/seed.ts"), { libraryIn } = await import("../src/library.ts"), { savedEmbed } = await import("../src/embed.ts"), { savedScore } = await import("../src/rerank.ts");
  await fillLibrary(db);
  const deps = { library: libraryIn(db, savedEmbed(), savedScore()), limit: new DailyLimit(), window: 20_000, today: () => "2026-12-30", reports: new Reports(db, steps), sendMail: async () => {}, askModel: modelFrom([route]), ...reportersFrom([route]) };
  const server = createApp(deps as unknown as Parameters<typeof createApp>[0], () => {}).listen(0, "127.0.0.1"), stop = new AbortController();
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    if (String(url).startsWith(base)) return realFetch(url, init);
    const asked = createHash("sha256").update(JSON.parse(init.body as string).messages[0].content).digest("hex").slice(0, 12), [call] = calls.splice(calls.findIndex((one) => one.asked === asked), 1) as [Call];
    return Response.json({ content: [{ type: "text", text: JSON.stringify(call.reply) }], stop_reason: "end_turn", usage: { input_tokens: call.tokensIn, output_tokens: call.tokensOut } });
  }) as typeof fetch;
  const ask = async (path: string, body?: object) => (await fetch(base + path, { headers: { authorization: "Bearer demo-mia", "content-type": "application/json" }, ...(body && { method: "POST", body: JSON.stringify(body) }) })).json() as Promise<any>;
  const until = async (id: string, status: string) => { for (;;) { const now = await ask(`/reports/${id}`); if (now.status === status) return now; assert.notEqual(now.status, "failed"); await new Promise((go) => setTimeout(go, 20)); } };
  const working = work(deps, () => {}, stop.signal, { pollMs: 20 });
  try {
    const { id } = await ask("/reports", { question: REQUEST, to: "omar" }), { asks } = await until(id, "waiting");
    await ask(`/reports/${id}/answer`, { question: asks.id, answer: "send" });
    await until(id, "done");
    stop.abort();
    await working;

    const [asked, answered] = [spans("POST /reports")[0]!, spans("POST /reports/{id}/answer")[0]!], runs = spans("invoke_workflow report");
    assert.deepEqual(runs.map((run) => [parentOf(run), run.attributes[N.outcome], run.attributes[N.report]]), [["POST /reports", "waiting", id], ["POST /reports/{id}/answer", "done", id]]);
    assert.notEqual(asked.spanContext().traceId, answered.spanContext().traceId, "hours can lie between the two");
    const chats = spans("chat small"), promptsIn = (parent: string) => chats.filter((one) => parentOf(one) === parent).map((one) => one.attributes[N.prompt]).sort();
    assert.deepEqual([promptsIn("invoke_workflow report"), promptsIn("invoke_workflow brief")], [["critic", "planner", "writer"], ["brief", "brief", "brief", "brief"]]);
    assert(chats.every((one) => one.spanContext().traceId === asked.spanContext().traceId));
    assert.equal(parentOf(spans("send mail")[0]!), "invoke_workflow report");
    assert(spans().every((one) => !one.name.includes(id)), "an ID in a name makes every name a new one");

    const all = JSON.stringify(spans().map(({ name, attributes, events, status }) => ({ name, attributes, events, status }))).toLowerCase();
    for (const word of ["november", "parcel", "lamp", "shade", "omar", "secret"]) assert(!all.includes(word), `"${word}" is in a span`);
  } finally {
    stop.abort();
    server.close();
    await close();
  }
});

test("a run that failed is marked, and the message of the error stays out", async () => {
  let taken = false;
  const stop = new AbortController(), row = { id: "r1", person: "mia", trace: null }, reports = { expire: async () => {}, take: async () => { if (taken) { stop.abort(); return null; } taken = true; return row; } };
  const broken = new Proxy({ reports }, { get: (deps, name) => (name === "reports" ? deps.reports : (() => { throw new Error("Mia's secret question"); })()) });
  await work(broken as unknown as Parameters<typeof work>[0], () => {}, stop.signal, { pollMs: 1 });
  const [run] = spans("invoke_workflow report");
  assert.deepEqual([run!.attributes[N.outcome], run!.attributes[N.error], run!.status], ["error", "error", { code: SpanStatusCode.ERROR }]);
});
test("an address that we don't have is no name for a span", async () => {
  const server = createApp({} as Parameters<typeof createApp>[0], () => {}).listen(0, "127.0.0.1");
  await once(server, "listening");
  await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/mias-secret/1`, { method: "POST" }).catch(() => {});
  server.close();
  assert.deepEqual(spans().map((one) => [one.name, one.attributes["http.route"]]), [["POST ?", "?"]]);
});

test("the spans reach a collector, without texts, and Atlas doesn't mind if there is none", async () => {
  const bodies: string[] = [], collector = http.createServer(async (request, response) => { let body = ""; for await (const part of request) body += part; bodies.push(`${request.url} ${body}`); response.end("{}"); }).listen(0, "127.0.0.1");
  await once(collector, "listening");
  await traced("chat small", { [N.model]: "small", question: "Secret question" }, async () => {});
  for (const port of [(collector.address() as AddressInfo).port, 1]) {
    process.env.OTEL_EXPORTER_OTLP_ENDPOINT = `http://127.0.0.1:${port}`;
    const processor = toCollector();
    processor.onEnd(spans()[0]!);
    await Promise.race([processor.shutdown().catch(() => {}), new Promise((go) => setTimeout(go, 2_000).unref())]);
  }
  delete process.env.OTEL_EXPORTER_OTLP_ENDPOINT;
  collector.close();
  assert.equal(bodies.length, 1);
  assert(bodies[0]!.startsWith("/v1/traces ") && bodies[0]!.includes("gen_ai.request.model"));
  assert(!bodies[0]!.includes("Secret"));
});
test("TODO 3: the last door stands in front of every exporter", async () => {
  const outside = new InMemorySpanExporter();
  await traced("chat small", { question: "Secret question" }, async () => {});
  guarded(outside).export(spans(), () => {});
  assert.deepEqual(outside.getFinishedSpans().map((one) => one.attributes), [{}]);
});
after(() => setTimeout(() => process.exit(), 3_000).unref());
