import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { anthropic } from "../src/llm/anthropic.ts";
import { ollama } from "../src/llm/ollama.ts";
import { openai } from "../src/llm/openai.ts";
import type { Adapter, Route, Talk, Task } from "../src/llm/types.ts";

type Case = { name: string; end: string; text: string | null; tokens: [number, number]; body: any };
type Saved = { request: { path: string; headers: object; body: object }; cases: Case[]; tools: { request: object; reply: any } };
const schema = { type: "object", properties: { answer: { type: "string" } }, required: ["answer"], additionalProperties: false };
const task: Task = { instructions: "Be brief.", input: "Why?", schema, maxOutput: 800, repair: "", timeMs: 1000, check: () => [] };

const talk: Talk = {
  instructions: "Be brief.", request: "Why?", maxOutput: 1500, tools: [{ name: "read", description: "Reads.", schema: { type: "object", properties: { id: { type: "string" } }, required: ["id"], additionalProperties: false } }],
  steps: [{ text: "Let me look.", calls: [{ id: "a", name: "read", args: { id: "D1" } }, { id: "b", name: "read", args: { id: "D9" } }], results: [{ id: "a", name: "read", text: "The text", error: false }, { id: "b", name: "read", text: "Not there", error: true }] }],
};
/** One suite for every provider. The file has one expected request, and saved replies with what we want to read in them. */
function check(label: string, provider: Route["provider"], adapter: Adapter) {
  const { request, cases, tools }: Saved = JSON.parse(readFileSync(new URL(`../replies/providers/${provider}.json`, import.meta.url), "utf8"));

  const route: Route = { provider, model: "the-model", tier: "small", window: 6000, url: "http://test", key: "secret-key", timeoutMs: 100 };
  test(`${label}: the request is exactly what the provider expects`, () => {
    assert.deepEqual(adapter.request(route, task), request);
  });
  test(`${label}: a conversation with tools is exactly what the provider expects`, () => {
    assert.deepEqual(adapter.toolRequest(route, talk), tools.request);
    const first: any = adapter.toolRequest(route, { ...talk, steps: [{ ...talk.steps[0]!, text: "" }] });
    assert.doesNotMatch(JSON.stringify(first), /"type":"text"|"role":"assistant","content":""\}/, "no empty text blocks");
  });
  test(`${label}: tool calls come out in our format`, () => {
    const { text, calls, end, tokensIn, tokensOut } = adapter.readStep(tools.reply);
    assert.deepEqual([text, end, tokensIn, tokensOut], ["Two more.", "complete", 700, 90]);
    assert.deepEqual(calls.map((one) => [one.name, one.args]), [["read", { id: "D2" }], ["read", { id: "D3" }]]);
    assert.equal(new Set(calls.map((one) => one.id)).size, 2);
    for (const { name, end, body } of cases) {
      const step = adapter.readStep(body);
      assert.deepEqual([step.end, step.calls], [end, []], name);
    }
  });
  test(`${label}: every kind of reply comes out in our format`, () => {
    for (const { name, end, text, tokens, body } of cases) {
      const reply = adapter.read(body);
      assert.equal(reply.end, end, name);
      assert.equal(typeof reply.text, "string", name);
      if (text) assert.equal(reply.text, text, name);
      assert.deepEqual([reply.tokensIn, reply.tokensOut], tokens, name);
    }
  });
}
check("Anthropic", "anthropic", anthropic);
check("OpenAI", "openai", openai);
check("Ollama", "ollama", ollama);

test("Ollama: a call keeps its ID, and gets one if it has none", () => {
  const { reply } = JSON.parse(readFileSync(new URL("../replies/providers/ollama.json", import.meta.url), "utf8")).tools;
  assert.deepEqual(ollama.readStep(reply).calls.map((one) => one.id), ["call_0", "call_x1"]);
});

test("OpenAI: broken arguments are left to the tool's check", () => {
  const { reply } = JSON.parse(readFileSync(new URL("../replies/providers/openai.json", import.meta.url), "utf8")).tools;
  reply.output[1].arguments = '{"id": "D';
  assert.deepEqual(openai.readStep(reply).calls[0]!.args, {});
});
