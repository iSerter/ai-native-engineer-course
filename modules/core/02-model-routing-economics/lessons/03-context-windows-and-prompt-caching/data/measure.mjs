#!/usr/bin/env node
/**
 * Repeats the lesson's measurements on your own machine. Takes a few minutes.
 *
 *   ollama pull granite4:3b
 *   node data/measure.mjs      (or one part: node data/measure.mjs 3)
 *
 * chat.json is a support chat we wrote: fixed text (policy and 90 products), 32 messages and a question.
 */
import fs from "node:fs";

const { fixed_text, facts, messages, question } = JSON.parse(fs.readFileSync(new URL("./chat.json", import.meta.url), "utf8"));
const user = (content) => ({ role: "user", content });
const system = (content) => ({ role: "system", content });

async function ask(label, prompt, window = 4096) {
  const response = await fetch("http://localhost:11434/api/chat", {
    method: "POST",
    body: JSON.stringify({ model: "granite4:3b", messages: prompt, stream: false, options: { num_ctx: window, num_predict: 30, temperature: 0 } }),
  });
  const reply = await response.json();
  const read = Math.round(reply.prompt_eval_duration / 1e6);
  console.log(`${label.padEnd(38)} HTTP ${response.status}  prompt ${reply.prompt_eval_count}  reused ${reply.prompt_eval_cached_count}  read in ${read} ms  ${JSON.stringify(reply.message.content.slice(0, 60))}`);
}

const only = process.argv[2]; // a part number, or nothing for all four
const part = (n) => !only || only === n;

if (part("1")) {
  console.log("\n1. Does the chat still fit in 4,096 tokens?");
  await ask("16th customer message", [system(fixed_text), ...messages.slice(0, -2), user(question)]);
  await ask("17th customer message", [system(fixed_text), ...messages, user(question)]);
  await ask("17th, in a window of 16,384", [system(fixed_text), ...messages, user(question)], 16384);
}

if (part("2")) {
  console.log("\n2. Drop the older half ourselves");
  const recent = messages.slice(16);
  await ask("Without the facts", [system(fixed_text), ...recent, user(question)]);
  await ask("With the facts", [system(`${fixed_text}\n\n${facts}`), ...recent, user(question)]);
}

if (part("3")) {
  console.log("\n3. Where does the time go?");
  const early = messages.slice(0, 18);
  for (let i = 0; i < 3; i++) {
    await ask("Time at the start", [system(`Current time: ${new Date().toISOString()}\n\n${fixed_text}`), ...early, user(question)], 8192);
  }
  for (let i = 0; i < 3; i++) {
    await ask("Time at the end", [system(fixed_text), ...early, user(`Current time: ${new Date().toISOString()}\n\n${question}`)], 8192);
  }
}

if (part("4")) {
  console.log("\n4. Drop a little every time, or half once?");
  const withFacts = system(`${fixed_text}\n\n${facts}`);
  for (const turn of [12, 13, 14, 15]) await ask("One exchange every time", [withFacts, ...messages.slice(2 * (turn - 8), 2 * turn + 2), user(question)]);
  for (const turn of [12, 13, 14, 15]) await ask("Half, once", [withFacts, ...messages.slice(12, 2 * turn + 2), user(question)]);
}
