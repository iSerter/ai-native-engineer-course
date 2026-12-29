#!/usr/bin/env node
/**
 * Turns the recorded steps of twelve support requests into OpenTelemetry spans, and asks them two questions.
 * Run: node data/trace.mjs (instant, nothing to install, no model needed)
 *
 * steps.json holds real runs of agent.mjs with Claude Haiku 5.5 through Claude Code, on 30 December 2026. The shop, its
 * customers and its tools are made up (shop.mjs). Durations are what the API took. The tools are stand-ins that wait
 * 15 ms, or 300 ms for the carrier. The time that Claude Code itself needed between two calls is left out.
 * steps.json is shorter than what agent.mjs writes: it has the length of each tool result, not the result.
 * Names follow https://github.com/open-telemetry/semantic-conventions-genai (status: Development).
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

export const requests = JSON.parse(readFileSync(join(import.meta.dirname, "steps.json"), "utf8"));
const MODEL = "claude-haiku-5-5";
const hex = (text, length) => createHash("sha256").update(text).digest("hex").slice(0, length);
/** Arguments can hold personal data, so they are off by default. These two tools only get an order number or an item. */
const SAFE_ARGUMENTS = ["list_orders", "delivery_status"];
/** Anthropic counts cached tokens apart. The conventions want all of them in one number. */
export const tokens_in = (step) => step.in + step.cache_read + step.cache_write;

/** One request becomes one trace: a span for the whole request, and inside it one for each model call and each tool. */
export function to_spans(request) {
  const trace = hex(`${request.version} ${request.customer} ${request.run}`, 32), root = hex(`${trace} root`, 16);
  const spans = [];
  let now = 0;
  const add = (name, ms, attributes) => {
    spans.push({ trace_id: trace, span_id: hex(`${trace} ${spans.length}`, 16), parent_span_id: root, name, start_ms: now, duration_ms: ms, attributes: { ...attributes, "user.id": String(request.customer) } });
    now += ms;
  };
  for (const step of request.steps) {
    add(`chat ${MODEL}`, step.ms, {
      "gen_ai.operation.name": "chat",
      "gen_ai.provider.name": "anthropic",
      "gen_ai.request.model": MODEL,
      "gen_ai.prompt.name": "support",
      "gen_ai.prompt.version": request.prompt_version,
      "gen_ai.usage.input_tokens": tokens_in(step),
      ...(step.cache_read && { "gen_ai.usage.cache_read.input_tokens": step.cache_read }),
      ...(step.cache_write && { "gen_ai.usage.cache_write.input_tokens": step.cache_write }),
      "gen_ai.usage.output_tokens": step.out,
    });
    if (step.reply.tool) add(`execute_tool ${step.reply.tool}`, step.tool_ms, { "gen_ai.operation.name": "execute_tool", "gen_ai.tool.name": step.reply.tool, ...(SAFE_ARGUMENTS.includes(step.reply.tool) && { "gen_ai.tool.call.arguments": JSON.stringify(step.reply.arguments ?? {}) }) });
  }
  const chats = spans.filter((span) => span.attributes["gen_ai.operation.name"] === "chat");
  const sum = (key) => chats.reduce((total, span) => total + span.attributes[key], 0);
  return [{
    trace_id: trace, span_id: root, name: "invoke_agent support", start_ms: 0, duration_ms: now,
    attributes: { "gen_ai.operation.name": "invoke_agent", "gen_ai.agent.name": "support", "user.id": String(request.customer), "gen_ai.usage.input_tokens": sum("gen_ai.usage.input_tokens"), "gen_ai.usage.output_tokens": sum("gen_ai.usage.output_tokens") },
  }, ...spans];
}

/** Input tokens of a list of spans. Only the chat spans count: the agent's span repeats their sum. */
export const input_tokens = (spans) => spans.filter((span) => span.attributes["gen_ai.operation.name"] === "chat").reduce((total, span) => total + span.attributes["gen_ai.usage.input_tokens"], 0);

if (process.argv[1] === import.meta.filename) {
  const day = requests.filter((request) => request.version === "before" && request.run === 1).map(to_spans);
  const n = (number) => number.toLocaleString("en-US");
  console.log("What the old log says");
  for (const [root] of day) console.log(`  POST /support  200  ${(root.duration_ms / 1000).toFixed(1)}s`);

  const all = day.reduce((total, spans) => total + input_tokens(spans), 0);
  console.log("\nWhich request used the most input tokens?");
  for (const spans of day.toSorted((a, b) => input_tokens(b) - input_tokens(a))) console.log(`  customer ${spans[0].attributes["user.id"].padEnd(3)} ${n(input_tokens(spans)).padStart(7)}  ${String(Math.round((100 * input_tokens(spans)) / all)).padStart(3)}%  ${spans.length} spans, ${(spans[0].duration_ms / 1000).toFixed(1)}s`);
  const all_spans = day.flat();
  const wrong = all_spans.reduce((total, span) => total + (span.attributes["gen_ai.usage.input_tokens"] ?? 0), 0);
  const rest = day.map(input_tokens).toSorted((a, b) => b - a).slice(1);
  console.log(`  all twelve: ${n(all)}; if you add up every span: ${n(wrong)}. The other eleven: ${n(rest.reduce((a, b) => a + b))}, the largest ${n(rest[0])}, the middle one ${n(rest[5])}`);

  const hotel = day.find(([root]) => root.attributes["user.id"] === "31");
  console.log("\nWhat happened in it?");
  for (const span of hotel) console.log(`  ${String(span.start_ms).padStart(5)} ms  +${String(span.duration_ms).padStart(4)} ms  ${span.parent_span_id ? "  " : ""}${span.name}${span.attributes["gen_ai.tool.call.arguments"] ? ` ${span.attributes["gen_ai.tool.call.arguments"]}` : ""}  ${span.attributes["gen_ai.usage.input_tokens"] ? n(span.attributes["gen_ai.usage.input_tokens"]) + " tokens in" : ""}`);
  console.log(`\nIts second call, as a span:\n${JSON.stringify(hotel.filter((span) => span.name.startsWith("chat"))[1], null, 2)}`);
}
