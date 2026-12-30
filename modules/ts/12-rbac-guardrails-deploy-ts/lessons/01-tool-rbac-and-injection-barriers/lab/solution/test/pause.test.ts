import assert from "node:assert/strict";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, test } from "node:test";
import { callModel, callStep } from "../src/llm/call.ts";
import { ANSWER_MS, MAX_PAUSES, pauseFor, waitIn } from "../src/llm/pause.ts";
import type { Attempt, Route, Task } from "../src/llm/types.ts";

const GOOD = JSON.stringify(JSON.parse(readFileSync(new URL("../replies/providers/anthropic.json", import.meta.url), "utf8")).cases.find((one: any) => one.name === "complete").body);
const servers: http.Server[] = [];
after(() => servers.forEach((server) => { server.closeAllConnections(); server.close(); }));
/** The first requests are refused with these headers. `times` says when each request came. */
async function refusing(...refusals: Record<string, string>[]) {
  const times: number[] = [], asked: string[] = [];
  const server = http.createServer(async (request, response) => {
    asked.push(JSON.parse(Buffer.concat(await request.toArray()).toString()).model);
    times.push(performance.now());
    const headers = refusals[times.length - 1];
    if (headers) response.writeHead(429, headers).end("{}");
    else response.end(GOOD);
  }).listen(0, "127.0.0.1");
  servers.push(server);
  await once(server, "listening");
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const route = (model: string, provider: Route["provider"] = "anthropic"): Route => ({ provider, model, tier: "small", window: 8192, url, key: "secret-key", timeoutMs: 1000 });
  return { route, times, asked };
}
const task: Task = { instructions: "i", input: "q", schema: {}, maxOutput: 800, repair: "", timeMs: 8000, check: () => [] };
async function ask(routes: Route[], given: Partial<Task> = {}, signal = AbortSignal.timeout(9000)) {
  const attempts: Attempt[] = [], started = performance.now();
  const value = await callModel(routes, { ...task, ...given }, signal, (one) => attempts.push(one)).catch((error: Error) => error);
  return { value, results: attempts.map((one) => one.result), ms: performance.now() - started };
}

test("TODO 1: we read how long to wait: milliseconds, seconds or a date", () => {
  const wait = (headers: Record<string, string>) => waitIn(new Headers(headers));
  assert.deepEqual([wait({ "retry-after": "2" }), wait({ "retry-after": "0" }), wait({ "retry-after-ms": "350", "retry-after": "1" }), wait({}), wait({ "retry-after": "soon" }), wait({ "x-should-retry": "false", "retry-after": "1" })], [2000, 0, 350, null, null, Infinity]);
  const date = wait({ "retry-after": new Date(Date.now() + 5000).toUTCString() })!;
  assert(date > 3000 && date <= 5000, `${date}`);
  assert.equal(wait({ "retry-after": "Wed, 21 Oct 2015 07:28:00 GMT" }), 0);
});

test("TODO 1: the pause is never shorter than the provider says, and it isn't the same for everybody", () => {
  const pauses = Array.from({ length: 200 }, () => pauseFor("http 429", 2000, 1, 60_000)!);
  assert(Math.min(...pauses) >= 2000 && Math.max(...pauses) <= 3000);
  assert(Math.max(...pauses) - Math.min(...pauses) > 500, "they are spread out");
  const second = Array.from({ length: 200 }, () => pauseFor("http 429", 2000, 2, 60_000)!);
  assert(Math.max(...second) > 3000 && Math.max(...second) <= 4000, "the second time, they are spread out more");
  assert(pauseFor("http 429", null, 1, 60_000)! >= 1000, "without a number, about one second");
});

test("TODO 1: we don't wait if it can't help, or if there is no time for an answer after it", () => {
  assert.equal(pauseFor("http 429", 5000, 1, 5000 + ANSWER_MS - 1), null);
  assert.equal(pauseFor("http 429", 1000, MAX_PAUSES + 1, 60_000), null);
  for (const result of ["ok", "http 500", "http 529", "no credit", "timeout", "rejected"]) assert.equal(pauseFor(result, 1000, 1, 60_000), null, result);
});

test("TODO 1: after a 429, the same model is asked again, and not too early", async (t) => {
  t.mock.method(Math, "random", () => 0.1);
  const { route, times, asked } = await refusing({ "retry-after": "1" }), { value, results } = await ask([route("a"), route("b", "openai")]);
  assert(!(value instanceof Error));
  assert.deepEqual([asked, results], [["a", "a"], ["http 429", "ok"]]);
  assert(times[1]! - times[0]! >= 1090, `${times[1]! - times[0]!} ms`);
});

test("TODO 1: a long wait goes to the other provider at once", async () => {
  const { route, asked } = await refusing({ "retry-after": "30" }), { ms } = await ask([route("a"), route("b", "openai")]);
  assert.deepEqual(asked, ["a", "b"]);
  assert(ms < 500, `${ms} ms`);
});

test("TODO 1: after two pauses we ask another provider, and the loop ends", async (t) => {
  t.mock.method(Math, "random", () => 0);
  const no = { "retry-after-ms": "10" }, { route, asked } = await refusing(no, no, no, no, no, no), { value } = await ask([route("a"), route("b", "openai")]);
  assert(value instanceof Error);
  assert.deepEqual(asked, ["a", "a", "a", "b"]);
});

test("TODO 1: when the person leaves during the pause, nobody is asked again", async () => {
  const { route, asked } = await refusing({ "retry-after": "2" }), page = new AbortController();
  setTimeout(() => page.abort("cancelled"), 100);
  const { value, ms } = await ask([route("a"), route("b", "openai")], {}, page.signal);
  assert(value instanceof Error);
  assert.deepEqual(asked, ["a"]);
  assert(ms < 1000, `${ms} ms`);
});

test("TODO 1: a step with tools waits in the same way", async (t) => {
  t.mock.method(Math, "random", () => 0);
  const { route, asked } = await refusing({ "retry-after-ms": "20" }), results: string[] = [];
  await callStep([route("a")], { prompt: { name: "p", version: "v" }, instructions: "i", request: "r", tools: [], steps: [], maxOutput: 100 }, AbortSignal.timeout(3000), (one) => results.push(one.result)).catch(() => {});
  assert.deepEqual([asked.length, results[0]], [2, "http 429"]);
});
