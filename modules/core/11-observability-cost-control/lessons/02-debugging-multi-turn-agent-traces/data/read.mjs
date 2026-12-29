#!/usr/bin/env node
/**
 * Reads the traces of lesson 1 as a whole: what was done twice, what was carried along, and what two changes did.
 * Run: node data/read.mjs (instant, nothing to install, no model needed)
 */
import { requests, to_spans, tokens_in } from "../../01-opentelemetry-genai-conventions/data/trace.mjs";

const n = (number) => Math.round(number).toLocaleString("en-US");
const s = (ms) => `${(ms / 1000).toFixed(1)}s`;
const sum = (list) => list.reduce((a, b) => a + b, 0);
const middle = (list) => { const sorted = list.toSorted((a, b) => a - b), half = sorted.length / 2; return sorted.length % 2 ? sorted[Math.floor(half)] : (sorted[half - 1] + sorted[half]) / 2; };
export const total_tokens = (request) => sum(request.steps.map(tokens_in));
export const total_ms = (request) => sum(request.steps.map((step) => step.ms + (step.tool_ms ?? 0)));
export const day = (version) => requests.filter((request) => request.version === version && request.run === 1);
export const hotel = (version) => requests.filter((request) => request.version === version && request.customer === 31);

/** Tool spans with the same name and the same arguments, in one trace. Tools without recorded arguments are left out. */
export function repeats(request) {
  const seen = {};
  for (const { attributes } of to_spans(request)) {
    const safe = attributes["gen_ai.tool.call.arguments"];
    if (safe) (seen[`${attributes["gen_ai.tool.name"]} ${safe}`] ??= []).push(1);
  }
  return Object.entries(seen).filter(([, times]) => times.length > 1).map(([call, times]) => [call, times.length]);
}

if (process.argv[1] === import.meta.filename) {
  const before = day("before"), after = day("after");
  const calls = (list) => list.flatMap((request) => request.steps.map((step) => step.ms));
  console.log("One call at a time");
  console.log(`  all other customers: ${calls(before.filter((one) => one.customer !== 31)).length} calls, middle ${s(middle(calls(before.filter((one) => one.customer !== 31))))}, slowest ${s(Math.max(...calls(before.filter((one) => one.customer !== 31))))}`);
  console.log(`  the hotel: ${hotel("before")[0].steps.map((step) => s(step.ms)).join(", ")}, middle ${s(middle(hotel("before")[0].steps.map((step) => step.ms)))}`);

  console.log("\nDone twice: the same tool with the same arguments");
  for (const request of before) for (const [call, times] of repeats(request)) console.log(`  customer ${request.customer}: ${times} times ${call}`);
  console.log(`  after the change: ${sum(after.map((request) => repeats(request).length))}; in the other four hotel runs before: ${hotel("before").slice(1).map((one) => repeats(one).map(([, times]) => times)).join(", ")}`);

  console.log("\nCarried along: input tokens of each call of the hotel");
  let last = 0;
  for (const step of hotel("before")[0].steps) { console.log(`  ${n(tokens_in(step)).padStart(7)}  (+${n(tokens_in(step) - last)})  then ${step.reply.tool ?? "the answer"}${step.result_characters ? `, result of ${n(step.result_characters)} characters` : ""}`); last = tokens_in(step); }

  console.log("\nBefore and after, the same twelve messages");
  for (const old of before) { const now = after.find((one) => one.customer === old.customer); console.log(`  customer ${String(old.customer).padEnd(3)} calls ${old.steps.length} -> ${now.steps.length}, tokens in ${n(total_tokens(old))} -> ${n(total_tokens(now))}, ${s(total_ms(old))} -> ${s(total_ms(now))}`); }
  console.log(`  all twelve: tokens in ${n(sum(before.map(total_tokens)))} -> ${n(sum(after.map(total_tokens)))}, calls ${calls(before).length} -> ${calls(after).length}, time ${s(sum(before.map(total_ms)))} -> ${s(sum(after.map(total_ms)))}, middle call ${s(middle(calls(before)))} -> ${s(middle(calls(after)))}`);
  const p95 = (list) => list.toSorted((a, b) => a - b)[Math.ceil(list.length * 0.95) - 1];
  for (const [name, list] of [["before", before], ["after", after]]) console.log(`  single calls ${name}: middle ${s(middle(calls(list)))}, 95% are faster than ${s(p95(calls(list)))}, slowest ${s(Math.max(...calls(list)))}, most input tokens in one call ${n(Math.max(...list.flatMap((one) => one.steps.map(tokens_in))))}`);
  for (const version of ["before", "after"]) console.log(`  the hotel ${version}, every run: ${hotel(version).map((one) => `${one.steps.length} calls, ${n(total_tokens(one))}, ${s(total_ms(one))}`).join(" | ")}`);

  // Claude Haiku 5.5 in December 2026, dollars per million tokens: input 0.10, cache write (5 minutes) 0.125, cache read 0.01
  const input_cost = (one) => sum(one.steps.map((step) => step.in * 0.1 + step.cache_write * 0.125 + step.cache_read * 0.01)) / 1000;
  const cached = hotel("before").toSorted((a, b) => sum(b.steps.map((x) => x.cache_read)) / total_tokens(b) - sum(a.steps.map((x) => x.cache_read)) / total_tokens(a))[0], first = hotel("before")[0];
  console.log("\nInput for 1,000 requests of the hotel");
  console.log(`  old tools, best case, ${n(sum(cached.steps.map((x) => x.cache_read)))} of ${n(total_tokens(cached))} tokens from the cache: $${input_cost(cached).toFixed(2)}`);
  console.log(`  old tools, first run, nothing in the cache yet, ${n(sum(first.steps.map((x) => x.cache_write)))} tokens written: $${input_cost(first).toFixed(2)}`);
  console.log(`  new tools, without a cache: $${((total_tokens(hotel("after")[0]) * 0.1) / 1000).toFixed(2)}`);
}
