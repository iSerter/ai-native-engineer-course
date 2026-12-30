import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { anthropic } from "../src/llm/anthropic.ts";
import { ollama } from "../src/llm/ollama.ts";
import { openai } from "../src/llm/openai.ts";
import type { Adapter, Route, Task } from "../src/llm/types.ts";

type Case = { name: string; end: string; text: string | null; tokens: [number, number]; body: any };
type Saved = { request: { path: string; headers: object; body: object }; cases: Case[] };
const schema = { type: "object", properties: { answer: { type: "string" } }, required: ["answer"], additionalProperties: false };
const task: Task = { instructions: "Be brief.", input: "Why?", schema, maxOutput: 800, repair: "", timeMs: 1000, check: () => [] };

/** One suite for every provider. The file has one expected request, and saved replies with what we want to read in them. */
function check(label: string, provider: Route["provider"], adapter: Adapter) {
  const { request, cases }: Saved = JSON.parse(readFileSync(new URL(`../replies/providers/${provider}.json`, import.meta.url), "utf8"));

  test(`${label}: the request is exactly what the provider expects`, () => {
    assert.deepEqual(adapter.request({ provider, model: "the-model", tier: "small", window: 6000, url: "http://test", key: "secret-key", timeoutMs: 100 }, task), request);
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
