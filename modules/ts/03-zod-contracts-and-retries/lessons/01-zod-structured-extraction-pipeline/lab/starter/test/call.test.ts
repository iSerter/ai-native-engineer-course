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
import { MAX_ATTEMPTS } from "../src/llm/next.ts";
import { routesFrom, windowOf } from "../src/llm/routes.ts";
import type { Attempt, Route, Task } from "../src/llm/types.ts";
import { modelFrom } from "../src/models.ts";
import { DailyLimit } from "../src/rules.ts";
import { DEADLINE_MS } from "../src/server.ts";

const body = (provider: string, name: string) => JSON.stringify(JSON.parse(readFileSync(new URL(`../replies/providers/${provider}.json`, import.meta.url), "utf8")).cases.find((one: any) => one.name === name).body);
const GOOD = { anthropic: body("anthropic", "complete"), openai: body("openai", "complete"), ollama: body("ollama", "complete") };
const PATHS: { [path: string]: Route["provider"] } = { "/v1/messages": "anthropic", "/v1/responses": "openai", "/api/chat": "ollama" };

/** One server plays all providers. Each provider, or one model of it, answers with [status, text], or never. */
const servers: http.Server[] = [];
after(() => servers.forEach((server) => { server.closeAllConnections(); server.close(); }));
type Answer = [number, string] | "never";
async function providers(answers: { [who: string]: Answer }) {
  const asked: string[] = [];
  const server = http.createServer(async (request, response) => {
    const provider = PATHS[request.url ?? ""]!, { model } = JSON.parse(Buffer.concat(await request.toArray()).toString());
    asked.push(`${provider} ${model}`);
    const answer = answers[`${provider} ${model}`] ?? answers[provider];
    if (answer && answer !== "never") response.writeHead(answer[0]).end(answer[1]);
  }).listen(0, "127.0.0.1");
  servers.push(server);
  await once(server, "listening");
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const route = (provider: Route["provider"], tier: Route["tier"] = "small", timeoutMs = 1000): Route => ({ provider, model: tier, tier, window: 8192, url, key: "secret-key", timeoutMs });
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
    assert.deepEqual([attempts[0]!.route, attempts[0]!.result, attempts[0]!.tokensIn, attempts[0]!.tokensOut], [`${provider}/small`, "ok", 612, 198]);
  }
  assert(Array.isArray((values[0] as any).points));
  assert.deepEqual(values[1], values[0]);
  assert.deepEqual(values[2], values[0]);
});

test("when a provider can't answer, the same tier of another one is asked, and both are reported", async () => {
  const bad: [string, Answer, boolean][] = [
    ["http 404", [404, "{}"], true], ["http 401", [401, "{}"], true], ["http 400", [400, "{}"], true], ["http 402", [402, "{}"], true], ["http 429", [429, "{}"], false],
    ["no credit", [429, '{"error":{"type":"insufficient_quota","code":"credit_balance_exhausted"}}'], true], ["http 529", [529, "{}"], false], ["timeout", "never", false],
  ];
  for (const [result, answer, alert] of bad) {
    const { route, asked } = await providers({ anthropic: answer, openai: [200, GOOD.openai] });
    const started = performance.now();
    const { value, attempts } = await call([route("anthropic", "small", answer === "never" ? 50 : 1000), route("anthropic", "large"), route("openai"), route("openai", "large")]);
    const took = performance.now() - started;
    assert(Array.isArray((value as any).points), result);
    assert.deepEqual(asked, ["anthropic small", "openai small"], result);
    assert.deepEqual(attempts.map((one) => [one.result, one.alert]), [[result, alert], ["ok", false]]);
    if (result === "timeout") assert(attempts[0]!.ms >= 45 && attempts[0]!.ms <= took + 1, "the time of this attempt");
  }
});

test("when the reply is the problem, a large model is asked", async () => {
  const bad: [string, Answer][] = [["cut off", [200, body("anthropic", "cut off")]], ["declined", [200, body("anthropic", "declined")]], ["unusable", [200, "<html>Welcome to the hotel Wi-Fi</html>"]]];
  for (const [result, answer] of bad) {
    const { route, asked } = await providers({ "anthropic small": answer, "anthropic large": [200, GOOD.anthropic] });
    const { attempts, results } = await call([route("anthropic"), route("anthropic", "large")]);
    assert.deepEqual(results, [result, "ok"]);
    assert.deepEqual(asked, ["anthropic small", "anthropic large"], result);
    if (result === "cut off") assert.equal(attempts[0]!.tokensOut, 30, "we pay for failed attempts too");
  }
});

test("a good answer ends the search", async () => {
  const { route, asked } = await providers({ anthropic: [200, GOOD.anthropic] });
  await call([route("anthropic"), route("anthropic", "large")]);
  assert.deepEqual(asked, ["anthropic small"]);
});

test("after two attempts it is over, with an error and a full record", async () => {
  const { route } = await providers({ "anthropic small": [500, "{}"], openai: [200, "{}"], "anthropic large": [200, GOOD.anthropic] });
  const { value, results } = await call([route("anthropic"), route("anthropic", "large"), route("openai"), route("openai", "large")]);
  assert(value instanceof Error);
  assert.deepEqual(results, ["http 500", "unusable"]);
});

test("when the person leaves, no other model is asked", async () => {
  const { route, asked } = await providers({ anthropic: "never", openai: [200, GOOD.openai] });
  const page = new AbortController();
  setTimeout(() => page.abort("cancelled"), 50);
  const { value, results } = await call([route("anthropic", "small", 5000), route("anthropic", "large"), route("openai")], {}, page.signal);
  assert(value instanceof Error);
  assert.deepEqual(results, ["stopped"]);
  assert.deepEqual(asked, ["anthropic small"]);
});

const keys = { ANTHROPIC_API_KEY: "secret-key", OPENAI_API_KEY: "secret-key" };
async function brief(env: { [name: string]: string }) {
  const records: RequestRecord[] = [], envelope = new Envelope(2000, (record) => records.push(record)), routes = routesFrom(env);
  const result = await createBrief({ documents, limit: new DailyLimit(), askModel: modelFrom(routes), window: windowOf(routes), today: () => "2026-12-30" }, envelope, people[0]!, "Why do customers send lamps back?");
  envelope.end(result.status);
  return { result, record: records[0]! };
}

test("TODO 4: the attempts of a brief are in its record, without the key and without the error text", async () => {
  const { url } = await providers({ anthropic: [401, '{"error":"secret-key is wrong"}'], openai: [200, GOOD.openai] });
  const { result, record } = await brief({ ...keys, ANTHROPIC_URL: url, OPENAI_URL: url });
  assert.equal(result.status, "done");
  assert.deepEqual(record.attempts.map((one) => [one.route, one.result, one.alert]), [["anthropic/claude-haiku-5-5", "http 401", true], ["openai/gpt-6-luna", "ok", false]]);
  assert(record.planned_tokens! > 300);
  assert.match(record.version!, /^[0-9a-f]{8}$/);
  assert.doesNotMatch(JSON.stringify(record), /secret-key/);
});

test("a brief with invented quotes goes to the large model", async () => {
  const invented = GOOD.anthropic.replaceAll(/(quote[^:]*: *[^a-z0-9]*)/g, "$1about ");
  assert.notEqual(invented, GOOD.anthropic);
  const { url, asked } = await providers({ "anthropic claude-haiku-5-5": [200, invented], "anthropic claude-sonnet-5": [200, GOOD.anthropic] });
  const { result, record } = await brief({ ANTHROPIC_API_KEY: "k", ANTHROPIC_URL: url });
  assert.equal(result.status, "done");
  assert.deepEqual(asked, ["anthropic claude-haiku-5-5", "anthropic claude-sonnet-5"]);
  assert.deepEqual(record.attempts.map((one) => one.result), ["rejected", "ok"]);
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
  assert.deepEqual((await call([{ ...route("anthropic"), url: oddUrl }, route("openai")])).results, ["no connection", "ok"]);
  assert.deepEqual((await call([{ ...route("openai"), url: oddUrl }])).results, ["http 401"]);
  assert.deepEqual(asked, ["openai small"]);
});

test("two attempts fit into the deadline, and a local model has no cloud behind it", () => {
  for (const one of routesFrom(keys)) assert(one.timeoutMs * MAX_ATTEMPTS < DEADLINE_MS);
  assert.deepEqual(routesFrom(keys).map((one) => `${one.provider} ${one.tier}`), ["anthropic small", "anthropic large", "openai small", "openai large"]);
  const local = routesFrom({ ...keys, OLLAMA_MODEL: "m" });
  assert.deepEqual(local.map((one) => one.provider), ["ollama"]);
  assert(local[0]!.timeoutMs < DEADLINE_MS);
  assert(windowOf(local) < windowOf(routesFrom(keys)));
  assert.deepEqual(routesFrom({}), []);
  for (const name of ["gemma4:cloud", "gpt-oss:120b-cloud"]) assert.throws(() => routesFrom({ OLLAMA_MODEL: name }), /cloud/);
});
