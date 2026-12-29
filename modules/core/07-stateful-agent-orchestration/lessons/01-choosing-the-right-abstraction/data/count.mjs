#!/usr/bin/env node
/**
 * Makes counts.json. You only need this if you change a text.
 * Run: npm install js-tiktoken, then node count.mjs
 * It counts with o200k_base, a public tokenizer from OpenAI. Other models count a little differently.
 */
import { writeFileSync } from "node:fs";
import { getEncoding } from "js-tiktoken";
import { requests } from "./designs.mjs";

const tokenizer = getEncoding("o200k_base");
const texts = new Set(Object.values(requests).flat(2));
writeFileSync(new URL("counts.json", import.meta.url), JSON.stringify(Object.fromEntries([...texts].map((t) => [t, tokenizer.encode(t).length])), null, 1));
