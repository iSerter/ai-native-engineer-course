/** The three providers stream in three formats, and the app hears the same. */
import assert from "node:assert/strict";
import { once } from "node:events";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, test } from "node:test";
import { callModel, NoUsableReply } from "../src/llm/call.ts";
import type { Attempt, Route, Task } from "../src/llm/types.ts";

const TEXT = ['{"points"', ': [], "missing": ["Größe"]}'], VALUE = { points: [], missing: ["Größe"] };
const sse = (...events: { type: string }[]) => events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
/** The events are shortened, but every field that we read is where the provider's documentation has it. */
const anthropic = (stop_reason = "end_turn", ...more: { type: string }[]) => sse(
  { type: "message_start", message: { usage: { input_tokens: 2, cache_read_input_tokens: 600, cache_creation_input_tokens: 10, output_tokens: 1 } } } as any, { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } } as any, { type: "ping" },
  ...TEXT.map((text) => ({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text } })), ...more,
  { type: "content_block_stop" }, { type: "message_delta", delta: { stop_reason }, usage: { output_tokens: 198 } } as any, { type: "message_stop" });
const openai = (last: object = { status: "completed" }, type = "response.completed") => sse(
  { type: "response.created" }, ...TEXT.map((delta) => ({ type: "response.output_text.delta", delta })),
  { type, response: { output: [{ type: "message", content: [{ type: "output_text", text: TEXT.join("") }] }], usage: { input_tokens: 612, output_tokens: 198 }, ...last } } as any);
const ollama = (done_reason = "stop") => [...TEXT.map((content) => ({ message: { content }, done: false })), { message: { content: "" }, done: true, done_reason, prompt_eval_count: 612, eval_count: 198 }].map((one) => `${JSON.stringify(one)}\n`);

const servers: http.Server[] = [];
after(() => servers.forEach((server) => { server.closeAllConnections(); server.close(); }));
/** Each model of the server writes these pieces. `hold` keeps the connection open after them, and `cut` breaks it. */
async function call(models: { [model: string]: { pieces: string[]; end?: "hold" | "cut" } }, given: Partial<Task> = {}, routes?: (url: string) => Route[]) {
  const bodies: any[] = [], heard: [number, string][] = [], attempts: Attempt[] = [];
  let left = false;
  const server = http.createServer(async (request, response) => {
    const body = JSON.parse(Buffer.concat(await request.toArray()).toString()), { pieces, end } = models[body.model]!;
    bodies.push(body);
    response.on("close", () => { left ||= !response.writableEnded; });
    for (const piece of pieces) { response.write(piece); await new Promise((go) => setTimeout(go, 3)); }
    if (end === "cut") response.destroy();
    else if (!end) response.end();
  }).listen(0, "127.0.0.1");
  servers.push(server);
  await once(server, "listening");
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const all = routes?.(url) ?? Object.keys(models).map((provider): Route => ({ provider: provider as Route["provider"], model: provider, tier: "small", window: 8192, url, key: "k", timeoutMs: 300 }));
  const task: Task = { instructions: "i", input: "q", schema: {}, maxOutput: 800, repair: "Rejected:", timeMs: 2000, check: () => [], ...given };
  const value = await callModel(all, task, AbortSignal.timeout(3000), (attempt) => attempts.push(attempt), (text, attempt) => heard.push([attempt, text])).catch((error: Error) => error);
  return { value, bodies, heard, attempts, results: attempts.map((one) => one.result), left: () => left };
}

test("TODO 1: every provider's stream arrives as the same text, the same value and the same numbers", async () => {
  for (const [provider, pieces] of Object.entries({ anthropic: anthropic(), openai: openai(), ollama: ollama() })) {
    const { value, bodies, heard, attempts } = await call({ [provider]: { pieces } });
    assert.deepEqual(value, VALUE, provider);
    assert.equal(bodies[0].stream, true);
    assert.deepEqual(heard, [[1, ""], [1, TEXT[0]], [1, TEXT.join("")]], provider);
    assert.deepEqual([attempts[0]!.result, attempts[0]!.tokensIn, attempts[0]!.tokensOut], ["ok", 612, 198], provider);
  }
});
test("TODO 1: a reply that was cut off or declined ends as before", async () => {
  for (const [provider, pieces, result] of [
    ["anthropic", anthropic("max_tokens"), "cut off"], ["anthropic", anthropic("refusal"), "declined"], ["ollama", ollama("length"), "cut off"],
    ["openai", openai({ status: "incomplete", incomplete_details: { reason: "max_output_tokens" } }, "response.incomplete"), "cut off"], ["openai", openai({ status: "failed", output: [], usage: null }, "response.failed"), "unusable"],
  ] as const) assert.deepEqual((await call({ [provider]: { pieces: [...pieces] } })).results, [result], provider);
});
test("TODO 1: a stream that breaks off, reports an error or stands still goes to the other provider, which starts again", async () => {
  const half = anthropic().slice(0, 4), error = sse({ type: "error", error: { type: "overloaded_error" } } as any);
  for (const [broken, result] of [[{ pieces: half }, "no connection"], [{ pieces: half, end: "cut" }, "no connection"], [{ pieces: [...half, ...error], end: "hold" }, "no connection"], [{ pieces: half, end: "hold" }, "timeout"]] as const) {
    const { value, results, heard } = await call({ anthropic: { ...broken, pieces: [...broken.pieces] }, openai: { pieces: openai() } });
    assert.deepEqual([value, results], [VALUE, [result, "ok"]]);
    assert.deepEqual(heard, [[1, ""], [1, TEXT[0]], [2, ""], [2, TEXT[0]], [2, TEXT.join("")]]);
  }
});
test("TODO 1: what a broken stream has said is kept for the rescue, with its tokens", async () => {
  const half = anthropic().slice(0, 4);
  for (const [end, result] of [["cut", "no connection"], ["hold", "timeout"]] as const) {
    const { value, attempts } = await call({ anthropic: { pieces: half, end } });
    assert(value instanceof NoUsableReply);
    assert.deepEqual([value.texts, attempts.map((one) => [one.result, one.tokensIn])], [[TEXT[0]], [[result, 612]]]);
  }
  const silent = await call({ anthropic: { pieces: half.slice(0, 1), end: "cut" } });
  assert.deepEqual((silent.value as NoUsableReply).texts, []);
});
test("TODO 1: errors in the streams of OpenAI and Ollama count too", async () => {
  assert.deepEqual((await call({ openai: { pieces: sse({ type: "error" }), end: "hold" } })).results, ["no connection"]);
  assert.deepEqual((await call({ ollama: { pieces: ['{"error": "the model stopped"}\n'], end: "hold" } })).results, ["no connection"]);
});
test("TODO 1: a rejected reply is written again, and its text is kept for the rescue", async () => {
  let checks = 0;
  const again = await call({ anthropic: { pieces: anthropic() } }, { check: () => (checks++ === 0 ? ["too long"] : []) });
  assert.deepEqual([again.value, again.results, again.heard.map(([attempt]) => attempt)], [VALUE, ["rejected", "ok"], [1, 1, 1, 2, 2, 2]]);
  const never = await call({ anthropic: { pieces: anthropic() } }, { check: () => ["too long"] });
  assert(never.value instanceof NoUsableReply);
  assert.deepEqual(never.value.texts, [TEXT.join(""), TEXT.join("")]);
});
