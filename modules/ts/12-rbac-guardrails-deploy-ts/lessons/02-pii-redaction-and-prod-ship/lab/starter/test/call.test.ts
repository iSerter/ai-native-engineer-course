import assert from "node:assert/strict";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, test } from "node:test";
import { documents, people } from "../src/data.ts";
import { libraryOf } from "../src/library.ts";
import { createBrief } from "../src/brief.ts";
import { Envelope, type RequestRecord } from "../src/envelope.ts";
import { callModel, callStep, NoUsableReply, withProblems } from "../src/llm/call.ts";
import { MAX_ATTEMPTS, MODEL_MS } from "../src/llm/next.ts";
import { routesFrom, windowOf } from "../src/llm/routes.ts";
import type { Attempt, Route, Task } from "../src/llm/types.ts";
import { INSTRUCTIONS } from "../src/model.ts";
import { modelFrom } from "../src/models.ts";
import { threeADay } from "./three.ts";
import { DEADLINE_MS } from "../src/server.ts";

const body = (provider: string, name: string) => JSON.stringify(JSON.parse(readFileSync(new URL(`../replies/providers/${provider}.json`, import.meta.url), "utf8")).cases.find((one: any) => one.name === name).body);
const GOOD = { anthropic: body("anthropic", "complete"), openai: body("openai", "complete"), ollama: body("ollama", "complete") };
const PATHS: { [path: string]: Route["provider"] } = { "/v1/messages": "anthropic", "/v1/responses": "openai", "/api/chat": "ollama" };

/** One server plays all providers. Each provider, or one model of it, answers with [status, text], or never. A list has one answer for each attempt. */
const servers: http.Server[] = [];
after(() => servers.forEach((server) => { server.closeAllConnections(); server.close(); }));
type Answer = [status: number, text: string, ms?: number] | "never";
const isList = (answer: Answer | Answer[] | undefined): answer is Answer[] => Array.isArray(answer) && Array.isArray(answer[0]);
async function providers(answers: { [who: string]: Answer | Answer[] }) {
  const asked: string[] = [], instructions: string[] = [];
  const server = http.createServer(async (request, response) => {
    const provider = PATHS[request.url ?? ""]!, { model, system } = JSON.parse(Buffer.concat(await request.toArray()).toString());
    asked.push(`${provider} ${model}`);
    instructions.push(system); // only Anthropic calls them that
    const all = answers[`${provider} ${model}`] ?? answers[provider], answer = isList(all) ? all[Math.min(asked.length, all.length) - 1] : all;
    if (answer && answer !== "never") setTimeout(() => response.writeHead(answer[0]).end(answer[1]), answer[2] ?? 0);
  }).listen(0, "127.0.0.1");
  servers.push(server);
  await once(server, "listening");
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const route = (provider: Route["provider"], tier: Route["tier"] = "small", timeoutMs = 1000): Route => ({ provider, model: tier, tier, window: 8192, url, key: "secret-key", timeoutMs });
  return { asked, instructions, route, url };
}
const task: Task = { instructions: "i", input: "q", schema: {}, maxOutput: 800, repair: "Rejected:", timeMs: 5000, check: () => [] };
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
    ["http 404", [404, "{}"], true], ["http 401", [401, "{}"], true], ["http 400", [400, "{}"], true], ["http 402", [402, "{}"], true],
    ["no credit", [429, '{"error":{"type":"insufficient_quota","code":"credit_balance_exhausted"}}'], true],
    ...["credit_balance_exhausted", "billing_not_active", "api_key_spend_limit_exceeded", "project_spend_limit_exceeded", "organization_spend_limit_exceeded", "organization_usage_limit_exceeded"].map((code): [string, Answer, boolean] => ["no credit", [429, JSON.stringify({ error: { type: "any", code } })], true]),
    ["no credit", [429, '{"type":"error","error":{"type":"rate_limit_error","details":{"error_code":"enforced_spend_limit_reached"}}}'], true], ["http 529", [529, "{}"], false], ["timeout", "never", false],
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

test("when we can't say what is wrong with the reply, a large model is asked", async () => {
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
  const result = await createBrief({ library: libraryOf(documents), limit: threeADay(), askModel: modelFrom(routes), window: windowOf(routes), today: () => "2026-12-30" }, envelope, people[0]!, "Why do customers send lamps back?");
  envelope.end(result.status);
  return { result, record: records[0]! };
}

test("the attempts of a brief are in its record, without the key and without the error text", async () => {
  const { url } = await providers({ anthropic: [401, '{"error":"secret-key is wrong"}'], openai: [200, GOOD.openai] });
  const { result, record } = await brief({ ...keys, ANTHROPIC_URL: url, OPENAI_URL: url });
  assert.equal(result.status, "done");
  assert.deepEqual(record.attempts.map((one) => [one.route, one.result, one.alert]), [["anthropic/claude-haiku-5-5", "http 401", true], ["openai/gpt-6-luna", "ok", false]]);
  assert(record.planned_tokens! > 300);
  assert.match(record.version!, /^[0-9a-f]{8}$/);
  assert.doesNotMatch(JSON.stringify(record), /secret-key/);
});

/** A reply of Anthropic with this text. */
const says = (text: string, stop_reason = "end_turn"): Answer => [200, JSON.stringify({ content: [{ type: "text", text }], stop_reason, usage: { input_tokens: 600, output_tokens: 100 } })];
const env = (url: string) => ({ ANTHROPIC_API_KEY: "k", ANTHROPIC_URL: url });
const shade = { claim: "Nine lamps had a cracked shade", document: "D3", quote: "9 had a cracked shade" }, tall = { claim: "Seven were too tall", document: "D3", quote: "7 were too tall" };
const long = { ...shade, claim: "Nine of the twenty-two lamps that customers sent back in November had a cracked shade" };
const reply = (...points: unknown[]) => JSON.stringify({ points, missing: [] });

test("the next attempt hears what was wrong, and only that attempt", async () => {
  const { route, asked, instructions } = await providers({ anthropic: [says('{"n":1}'), says('{"n":2}')] });
  const { value, attempts } = await call([route("anthropic"), route("anthropic", "large")], { check: (value: any) => (value.n === 1 ? ["n: too small", "m: is missing"] : []) });
  assert.deepEqual(value, { n: 2 });
  assert.equal(asked.length, 2);
  assert.deepEqual(instructions, ["i", "i\n\nRejected:\n- n: too small\n- m: is missing"]);
  assert.deepEqual(attempts.map((one) => [one.result, one.problems]), [["rejected", ["n: too small", "m: is missing"]], ["ok", []]]);
});

test("text that isn't JSON is a problem with a name too", async () => {
  const { route, instructions } = await providers({ anthropic: [says("Sure! Here are the points"), says("{}")] });
  assert.deepEqual((await call([route("anthropic"), route("anthropic", "large")])).value, {});
  assert.match(instructions[1]!, /not valid JSON/);
  assert.doesNotMatch(instructions[1]!, /Sure/);
});

test("a brief with a claim that is too long is repaired by the same model", async () => {
  const { url, asked, instructions } = await providers({ anthropic: [says(reply(shade, long)), says(reply(shade))] });
  const { result, record } = await brief(env(url));
  assert(result.status === "done" && !result.partial);
  assert.deepEqual(asked, ["anthropic claude-haiku-5-5", "anthropic claude-haiku-5-5"]);
  assert.equal(instructions[1], `${INSTRUCTIONS}\n\nAn earlier reply was rejected:\n- points.1.claim: at most 12 words`);
  assert.deepEqual(record.attempts.map((one) => [one.result, one.problems]), [["rejected", ["points.1.claim: at most 12 words"]], ["ok", []]]);
});

test("when nobody gives a good reply, the points that hold are shown as a partial brief", async () => {
  const cutOff = `{"points": [${JSON.stringify(shade)}, ${JSON.stringify(tall)}, {"claim": "Six were the`;
  for (const [answers, count] of [[[says(reply(shade, long)), says(reply(long, tall, shade))], 2], [[says(reply(shade, tall, long)), says(reply(long, long))], 2], [[says(cutOff, "max_tokens"), says("{}")], 2], [[says(reply(shade, long)), [500, "{}"]], 1]] as [Answer[], number][]) {
    const { url } = await providers({ anthropic: answers });
    const { result } = await brief(env(url));
    assert(result.status === "done", result.status);
    assert.equal(result.partial, true);
    assert.equal(result.text.split("[D3]").length - 1, count);
    assert.doesNotMatch(result.text, /twenty/);
  }
});

test("a partial brief says what the model couldn't find, or that we don't know", async () => {
  const text = JSON.stringify({ points: [shade, long], missing: ["the price", "", "the year", "the shop", "the colour"] });
  for (const [answer, missing] of [[says(text), ["the price", "the year", "the shop"]], [says(text.slice(0, -5), "max_tokens"), null]] as [Answer, string[] | null][]) {
    const { url } = await providers({ anthropic: answer });
    const { result } = await brief(env(url));
    assert(result.status === "done" && result.partial);
    assert.deepEqual(result.missing, missing);
  }
});

test("a slow second attempt is stopped in time to save the first reply", async () => {
  const [status, text] = says(reply(shade, long)) as [number, string];
  const { route } = await providers({ anthropic: [status, text, 400] });
  const { value, results } = await call([route("anthropic", "small", 5000)], { timeMs: 700, check: () => ["n: too small"] });
  assert(value instanceof NoUsableReply);
  assert.deepEqual(value.texts, [reply(shade, long)]);
  assert.deepEqual(results, ["rejected", "timeout"]);
});

test("the problems go into a copy of the task", () => {
  const before = structuredClone({ ...task, check: null });
  withProblems(task, ["n: too small"]);
  assert.deepEqual({ ...task, check: null }, before);
});

test("when no point holds either, the brief fails", async () => {
  const { url } = await providers({ anthropic: says(reply(long)) });
  assert.equal((await brief(env(url))).result.status, "failed");
});

test("the text of a model that declined is never used", async () => {
  const { route } = await providers({ anthropic: [says(reply(shade), "refusal"), says(reply(tall), "max_tokens")] });
  const { value } = await call([route("anthropic"), route("anthropic", "large")]);
  assert(value instanceof NoUsableReply);
  assert.deepEqual(value.texts, [reply(tall)]);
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
  assert.deepEqual((await call([{ ...route("anthropic"), url: oddUrl }, route("openai")])).results, ["http 307", "ok"]);
  assert.deepEqual((await call([{ ...route("openai"), url: oddUrl }])).results, ["http 401"]);
  assert.deepEqual(asked, ["openai small"]);
});

test("two attempts fit into the deadline, and a local model has no cloud behind it", () => {
  for (const one of routesFrom(keys)) assert(one.timeoutMs * MAX_ATTEMPTS < DEADLINE_MS);
  assert.deepEqual(routesFrom(keys).map((one) => `${one.provider} ${one.tier}`), ["anthropic small", "anthropic large", "openai small", "openai large"]);
  const local = routesFrom({ ...keys, OLLAMA_MODEL: "m" });
  assert.deepEqual(local.map((one) => one.provider), ["ollama"]);
  assert(local[0]!.timeoutMs < DEADLINE_MS);
  assert(MODEL_MS < DEADLINE_MS, "time to save what is good");
  assert(windowOf(local) < windowOf(routesFrom(keys)));
  assert.deepEqual(routesFrom({}), []);
  for (const name of ["gemma4:cloud", "gpt-oss:120b-cloud"]) assert.throws(() => routesFrom({ OLLAMA_MODEL: name }), /cloud/);
});

test("a conversation with tools can go on with another provider", async () => {
  const saved = (provider: string) => JSON.stringify(JSON.parse(readFileSync(new URL(`../replies/providers/${provider}.json`, import.meta.url), "utf8")).tools.reply);
  const { route, asked } = await providers({ anthropic: [529, "{}"], openai: [200, saved("openai")] });
  const attempts: Attempt[] = [], step = await callStep([route("anthropic"), route("openai")], { instructions: "i", request: "r", tools: [], steps: [], maxOutput: 100 }, AbortSignal.timeout(3000), (one) => attempts.push(one));
  assert.deepEqual(step.calls.map((one) => one.id), ["c", "d"]);
  assert.deepEqual(asked, ["anthropic small", "openai small"]);
  assert.deepEqual(attempts.map((one) => [one.result, one.tokensOut]), [["http 529", 0], ["ok", 90]]);
  const down = await providers({ anthropic: [401, "{}"] });
  await assert.rejects(callStep([down.route("anthropic")], { instructions: "i", request: "r", tools: [], steps: [], maxOutput: 100 }, AbortSignal.timeout(3000), (one) => assert.equal(one.alert, true)), NoUsableReply);
});
