#!/usr/bin/env node
/**
 * Makes vectors.json. You only need this if you change the sentence or the parts.
 * Run: npm install @huggingface/transformers, then node embed.mjs. The model is the last lesson's.
 */
import { writeFileSync } from "node:fs";
import { pipeline } from "@huggingface/transformers";
import { parts } from "../../01-why-naive-rag-fails/data/catalogue.mjs";

const embed = await pipeline("feature-extraction", "Xenova/bge-small-en-v1.5", { dtype: "q8" });
const ask = ({ number }) =>
  `Represent this sentence for searching relevant passages: I dropped my lamp, do you still have ${number}?`;

const rows = [];
for (let i = 0; i < parts.length; i += 40)
  rows.push(...(await embed(parts.slice(i, i + 40).map(ask), { pooling: "cls", normalize: true })).tolist());
const bytes = Int8Array.from(rows.flat(), (x) => Math.round(x * 2 * 127)); // one byte for each number, as before
writeFileSync(new URL("vectors.json", import.meta.url), JSON.stringify({ in_sentences: Buffer.from(bytes.buffer).toString("base64") }));
