import assert from "node:assert/strict";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, test } from "node:test";
import { documents, people } from "../src/data.ts";
import { createBrief } from "../src/brief.ts";
import { Envelope, type RequestRecord } from "../src/envelope.ts";
import { callModel } from "../src/llm/call.ts";
import { routesFrom } from "../src/llm/routes.ts";
import type { Attempt, Route, Task } from "../src/llm/types.ts";
import { modelFrom } from "../src/models.ts";
import { DailyLimit } from "../src/rules.ts";
import { DEADLINE_MS } from "../src/server.ts";

const body = (provider: string, name: string) => JSON.stringify(JSON.parse(readFileSync(new URL(`../replies/providers/${provider}.json`, import.meta.url), "utf8")).cases.find((one: any) => one.name === name).body);
const GOOD = { anthropic: body("anthropic", "complete"), openai: body("openai", "complete"), ollama: body("ollama", "complete") };
const PATHS: { [path: string]: Route["provider"] } = { "/v1/messages": "anthropic", "/v1/responses": "openai", "/api/chat": "ollama" };

/** One server plays all providers. Each provider answers with [status, text], or never. */
const servers: http.Server[] = [];
after(() => servers.forEach((server) => { server.closeAllConnections(); server.close(); }));
async function providers(answers: { [provider in Route["provider"]]?: [number, string] | "never" }) {
  const asked: string[] = [];
  const server = http.createServer((request, response) => {
    const provider = PATHS[request.url ?? ""]!, answer = answers[provider];
    asked.push(provider);
    if (answer && answer !== "never") response.writeHead(answer[0]).end(answer[1]);
  }).listen(0, "127.0.0.1");
  servers.push(server);
  await once(server, "listening");
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const route = (provider: Route["provider"], timeoutMs = 1000): Route => ({ provider, model: "m", url, key: "secret-key", timeoutMs });
  return { asked, route, url };
}
const task: Task = { instructions: "i", input: "q", schema: {}, maxOutput: 800, accept: () => true };
async function call(routes: Route[], given: Partial<Task> = {}, signal: AbortSignal = AbortSignal.timeout(3000)) {
  const attempts: Attempt[] = [];
  const report = (attempt: Attempt) => {
    if (attempts.push(attempt) > 20) throw new Error("the loop doesn't end"); // no time limit can stop a loop that never waits
  };
  const value = await callModel(routes, { ...task, ...given }, signal, report).catch((error: Error) => error);
  return { value, attempts, results: attempts.map((one) => one.result) };
}

test("each provider's reply arrives as the same value", async () => {
  const { route } = await providers({ anthropic: [200, GOOD.anthropic], openai: [200, GOOD.openai], ollama: [200, GOOD.ollama] });
  const values = [];
  for (const provider of ["anthropic", "openai", "ollama"] as const) {
    const { value, attempts } = await call([route(provider)]);
    values.push(value);
    assert.deepEqual([attempts[0]!.route, attempts[0]!.result, attempts[0]!.tokensIn, attempts[0]!.tokensOut], [`${provider}/m`, "ok", 612, 198]);
  }
  assert(Array.isArray((values[0] as any).points));
  assert.deepEqual(values[1], values[0]);
  assert.deepEqual(values[2], values[0]);
});

test("TODO 3: when the first model fails, the next one is asked, and both are reported", async () => {
  const bad: [string, [number, string] | "never", boolean][] = [
    ["http 404", [404, "{}"], true], ["http 401", [401, "{}"], true], ["http 400", [400, "{}"], true], ["http 402", [402, "{}"], true], ["http 429", [429, "{}"], false], ["no credit", [429, '{"error":{"type":"insufficient_quota","code":"credit_balance_exhausted"}}'], true], ["http 529", [529, "{}"], false],
    ["cut off", [200, body("anthropic", "cut off")], false], ["declined", [200, body("anthropic", "declined")], false],
    ["unusable", [200, "<html>Welcome to the hotel Wi-Fi</html>"], false], ["timeout", "never", false],
  ];
  for (const [result, answer, alert] of bad) {
    const { route, asked } = await providers({ anthropic: answer, openai: [200, GOOD.openai] });
    const started = performance.now();
    const { value, attempts } = await call([route("anthropic", answer === "never" ? 50 : 1000), route("openai")]);
    const took = performance.now() - started;
    assert(Array.isArray((value as any).points), result);
    assert.deepEqual(asked, ["anthropic", "openai"], result);
    assert.deepEqual(attempts.map((one) => [one.result, one.alert]), [[result, alert], ["ok", false]]);
    if (result === "cut off") assert.equal(attempts[0]!.tokensOut, 30, "we pay for failed attempts too");
    if (result === "timeout") assert(attempts[0]!.ms >= 45 && attempts[0]!.ms <= took + 1, "the time of this attempt");
  }
});

test("TODO 3: a good answer ends the search", async () => {
  const { route, asked } = await providers({ anthropic: [200, GOOD.anthropic], openai: [200, GOOD.openai] });
  await call([route("anthropic"), route("openai")]);
  assert.deepEqual(asked, ["anthropic"]);
});

test("TODO 3: a reply that we don't accept counts as a failed attempt", async () => {
  const { route } = await providers({ anthropic: [200, GOOD.anthropic], openai: [200, GOOD.openai] });
  let looked = 0;
  const { results } = await call([route("anthropic"), route("openai")], { accept: () => ++looked === 2 });
  assert.deepEqual(results, ["rejected", "ok"]);
});

test("TODO 3: when all fail, there is an error, and the record has every attempt", async () => {
  const { route } = await providers({ anthropic: [500, "{}"], openai: [429, "{}"] });
  const { value, results } = await call([route("anthropic"), route("openai")]);
  assert(value instanceof Error);
  assert.deepEqual(results, ["http 500", "http 429"]);
});

test("TODO 3: when the person leaves, no other model is asked", async () => {
  const { route, asked } = await providers({ anthropic: "never", openai: [200, GOOD.openai] });
  const page = new AbortController();
  setTimeout(() => page.abort("cancelled"), 50);
  const { value, results } = await call([route("anthropic", 5000), route("openai")], {}, page.signal);
  assert(value instanceof Error);
  assert.deepEqual(results, ["stopped"]);
  assert.deepEqual(asked, ["anthropic"]);
});

test("the attempts of a brief are in its record, without the key and without the error text", async () => {
  const { url } = await providers({ anthropic: [401, '{"error":"secret-key is wrong"}'], openai: [200, GOOD.openai] });
  const records: RequestRecord[] = [], envelope = new Envelope(2000, (record) => records.push(record));
  const askModel = modelFrom(routesFrom({ ANTHROPIC_API_KEY: "secret-key", ANTHROPIC_URL: url, OPENAI_API_KEY: "secret-key", OPENAI_URL: url }));
  const result = await createBrief({ documents, limit: new DailyLimit(), askModel, today: () => "2026-12-30" }, envelope, people[0]!, "Why do customers send lamps back?");
  envelope.end(result.status);
  assert.equal(result.status, "done");
  assert.deepEqual(records[0]!.attempts.map((one) => [one.route, one.result, one.alert]), [["anthropic/claude-haiku-5-5", "http 401", true], ["openai/gpt-6-luna", "ok", false]]);
  assert.doesNotMatch(JSON.stringify(records), /secret-key/);
});

test("a redirect is not followed, and an error is known before its text has arrived", async () => {
  const { url, route, asked } = await providers({ openai: [200, GOOD.openai] });
  const odd = http.createServer((request, response) => {
    if (request.url === "/v1/messages") return void response.writeHead(307, { location: `${url}/v1/messages` }).end();
    response.writeHead(401, { "content-length": "1000" }).write("half"); // and then nothing
  }).listen(0, "127.0.0.1");
  servers.push(odd);
  await once(odd, "listening");
  const oddUrl = `http://127.0.0.1:${(odd.address() as AddressInfo).port}`;
  const { results } = await call([{ ...route("anthropic"), url: oddUrl }, { ...route("openai"), url: oddUrl }, route("openai")]);
  assert.deepEqual(results, ["no connection", "http 401", "ok"]);
  assert.deepEqual(asked, ["openai"]);
});

test("all routes together fit into the deadline, and a local model has no cloud behind it", () => {
  const keys = { ANTHROPIC_API_KEY: "a", OPENAI_API_KEY: "b" };
  for (const env of [keys, { ...keys, OLLAMA_MODEL: "m" }]) assert(routesFrom(env).reduce((sum, one) => sum + one.timeoutMs, 0) < DEADLINE_MS);
  assert.deepEqual(routesFrom(keys).map((one) => one.provider), ["anthropic", "openai"]);
  assert.deepEqual(routesFrom({ ...keys, OLLAMA_MODEL: "m" }).map((one) => one.provider), ["ollama"]);
  assert.deepEqual(routesFrom({}), []);
  for (const name of ["gemma4:cloud", "gpt-oss:120b-cloud"]) assert.throws(() => routesFrom({ OLLAMA_MODEL: name }), /cloud/);
});
