#!/usr/bin/env node
/**
 * Makes vectors.json. You only need this if you change a text or a question.
 * Run: npm install @huggingface/transformers, then node embed.mjs
 *
 * The model is bge-small-en-v1.5, a 34 MB download in this form. It turns a text into 384 numbers.
 */
import { writeFileSync } from "node:fs";
import { pipeline } from "@huggingface/transformers";
import { list, parts } from "./catalogue.mjs";
import { pages } from "./help.mjs";
import { cut } from "./search.mjs";

const embed = await pipeline("feature-extraction", "Xenova/bge-small-en-v1.5", { dtype: "q8" });

/** We save each number in one byte. All of them are between -0.5 and 0.5. */
function to_byte(x) {
  if (Math.abs(x) > 0.5) throw new Error(`${x} doesn't fit`);
  return Math.round(x * 2 * 127);
}
async function vectors(texts) {
  const rows = [];
  for (let i = 0; i < texts.length; i += 40)
    rows.push(...(await embed(texts.slice(i, i + 40), { pooling: "cls", normalize: true })).tolist());
  return Buffer.from(Int8Array.from(rows.flat(), to_byte).buffer).toString("base64");
}

// The model's makers recommend this line in front of a question.
const question = (text) => `Represent this sentence for searching relevant passages: ${text}`;

const result = {
  texts: await vectors([...parts, ...pages].map(({ text }) => text)),
  numbers: await vectors(parts.map(({ number }) => question(`Do you have ${number}?`))),
  words: await vectors(pages.map(({ ask }) => question(ask))),
  pieces: await vectors(cut(list, 500)),
};
writeFileSync(new URL("vectors.json", import.meta.url), JSON.stringify(result));
