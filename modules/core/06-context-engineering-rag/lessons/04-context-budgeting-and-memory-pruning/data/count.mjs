#!/usr/bin/env node
/**
 * Makes counts.json. You only need this if you change a text.
 * Run: npm install js-tiktoken, then node count.mjs
 *
 * It counts with o200k_base, a public tokenizer from OpenAI. Other models split text differently,
 * so their counts will be a little different.
 */
import { writeFileSync } from "node:fs";
import { getEncoding } from "js-tiktoken";
import { everything, facts, input } from "./budget.mjs";

const tokenizer = getEncoding("o200k_base");
const texts = new Set([...Object.values(everything).flat(), ...facts, ...input.texts]);
const counts = Object.fromEntries([...texts].map((text) => [text, tokenizer.encode(text).length]));
writeFileSync(new URL("counts.json", import.meta.url), JSON.stringify(counts, null, 1));
