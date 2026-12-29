#!/usr/bin/env node
/** The quick way to read a reply, and our adapters, side by side on the same saved replies. Run: node data/naive.ts (no model needed) */
import { readFileSync } from "node:fs";
import { anthropic } from "../lab/solution/src/llm/anthropic.ts";
import { ollama } from "../lab/solution/src/llm/ollama.ts";
import { openai } from "../lab/solution/src/llm/openai.ts";

const quick: { [provider: string]: (body: any) => string } = {
  anthropic: (body) => body.content[0].text,
  openai: (body) => body.output[0].content[0].text,
  ollama: (body) => body.message.content,
};
const adapters = { anthropic, openai, ollama };
const messages = new Set<string>();
for (const [provider, adapter] of Object.entries(adapters)) {
  const { cases } = JSON.parse(readFileSync(new URL(`../lab/solution/replies/providers/${provider}.json`, import.meta.url), "utf8"));
  console.log(`\n${provider}`);
  for (const one of cases) {
    let seen = "ok";
    try { JSON.parse(quick[provider]!(one.body)); } catch (error) { seen = (error as Error).message; messages.add(seen); }
    console.log(`  ${one.name.padEnd(28)} quick way: ${seen.slice(0, 72).padEnd(74)} adapter: ${adapter.read(one.body).end}`);
  }
}
