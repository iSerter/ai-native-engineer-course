#!/usr/bin/env node
/**
 * Everything the code could send, and what this question needs, counted in tokens.
 * Run: node data/budget.mjs (nothing to install, no model needed)
 *
 * counts.json holds the token counts. We made them once, with count.mjs.
 */
import { readFileSync } from "node:fs";
import { instructions, messages, order, parcel, question, searches } from "./chat.mjs";

const line = ([who, text]) => `${who}: ${text}`;

/** What the order tool should return to the model: the fields it needs, and nothing else. */
export const short_order = ({ id, lines, shipping }) =>
  `Order ${id}: ${lines.map(({ title, year, quantity }) => `${quantity} ${title}, ${year}`).join("; ")}. Delivered ${shipping.delivered_at.slice(0, 16).replace("T", " ")}.`;

/** Facts that our own code has checked or decided during the chat. */
export const facts = [
  short_order(order),
  "Damage: glass shade broken on arrival. Within 30 days, so a refund or a free replacement part is allowed.",
  "The customer chose: keep the lamp, get a new shade for free.",
];

export const everything = {
  instructions: [instructions],
  "order from the tool": [JSON.stringify(order)],
  "parcel from the tool": [JSON.stringify(parcel)],
  "three searches": searches.flatMap(({ found }) => found),
  chat: messages.map(line),
  "new question": [line(["customer", question])],
};

/** The parts of the prompt, in order, each with the most tokens it may use. The total is module 1's 1,000. */
export const limits = { instructions: 100, facts: 150, chat: 300, texts: 300, "new question": 150 };

const sum_of = (items, count) => items.reduce((total, item) => total + count(item), 0);

/**
 * Where the chat starts in this prompt. Save it, and pass it back in with the next request:
 * then the start stays the same for many requests, and moves by half when it has to.
 */
export function chat_start({ messages, start }, count) {
  const last = messages.findLastIndex((message) => message.startsWith("customer"));
  while (sum_of(messages.slice(start), count) > limits.chat) {
    if (start >= last) throw new Error(`chat: the last exchange alone is over the limit of ${limits.chat} tokens`);
    start += Math.ceil((messages.length - start) / 2);
    while (start < last && !messages[start].startsWith("customer")) start++;
    start = Math.min(start, last);
  }
  return start;
}

/** The best five texts, without copies. One that doesn't fit is skipped, never cut. */
export function choose_texts(texts, count) {
  const chosen = [];
  for (const text of [...new Set(texts)].slice(0, 5)) if (sum_of([...chosen, text], count) <= limits.texts) chosen.push(text);
  return chosen;
}

export function build_prompt({ instructions, facts, chat, texts, question }, count) {
  // These have no replacement. Too long means a mistake in our code, or a message that is too long.
  for (const [name, items] of [["instructions", [instructions]], ["facts", facts], ["new question", [question]]])
    if (sum_of(items, count) > limits[name]) throw new Error(`${name}: over the limit of ${limits[name]} tokens`);
  const start = chat_start(chat, count);
  return {
    start,
    parts: { instructions: [instructions], facts, chat: chat.messages.slice(start), texts: choose_texts(texts, count), "new question": [question] },
  };
}

export const input = {
  instructions, facts, chat: { messages: messages.map(line), start: 0 },
  texts: searches.at(-1).found, question: line(["customer", question]),
};

if (process.argv[1] === import.meta.filename) {
  const saved = JSON.parse(readFileSync(new URL("counts.json", import.meta.url), "utf8"));
  const count = (text) => saved[text] ?? (() => { throw new Error("New text: run count.mjs again"); })();
  const sum = (items) => items.reduce((total, item) => total + count(item), 0);

  console.log("Everything");
  for (const [name, items] of Object.entries(everything)) console.log(`  ${name.padEnd(22)} ${String(sum(items)).padStart(5)}`);
  console.log(`  ${"total".padEnd(22)} ${String(sum(Object.values(everything).flat())).padStart(5)}`);

  const all = everything["three searches"], different = [...new Set(all)];
  console.log(`\nThe searches: ${all.length} texts, ${different.length} different ones, ${sum(all)} -> ${sum(different)} tokens`);
  const free = searches.map(({ ask, found }) => `${found.findIndex((t) => t.startsWith("Something arrived damaged")) + 1} for "${ask}"`);
  console.log(`  place of the page that says a replacement is free: ${free.join(", ")}`);
  console.log(`The order: ${count(JSON.stringify(order))} -> ${count(short_order(order))} tokens`);
  const answer = [...facts, ...searches.at(-1).found.filter((t) => t.includes(". Shade for the Arden lamp, 2026"))];
  console.log(`What answers the question: ${sum(answer)} tokens`);

  console.log("\nWith a limit for each part");
  const { parts } = build_prompt(input, count);
  for (const [name, items] of Object.entries(parts))
    console.log(`  ${name.padEnd(22)} ${String(sum(items)).padStart(5)} of ${String(limits[name]).padStart(4)}`);
  console.log(`  ${"total".padEnd(22)} ${String(sum(Object.values(parts).flat())).padStart(5)} of ${Object.values(limits).reduce((a, b) => a + b, 0)}`);

  const longer = build_prompt({ ...input, chat: { messages: Array(10).fill(input.chat.messages).flat(), start: 0 } }, count);
  console.log(`  with a chat ten times as long: ${sum(Object.values(longer.parts).flat())}, facts kept: ${longer.parts.facts.length} of ${facts.length}`);

  // The same long chat, one exchange at a time. How often does the start of the chat move?
  let chat = { messages: [], start: 0 }, moves = 0, requests = 0;
  for (let i = 0; i < 100; i += 2) {
    chat.messages.push(...input.chat.messages.slice(i % 10, (i % 10) + 2));
    const { start } = build_prompt({ ...input, chat }, count);
    requests++;
    if (start !== chat.start) moves++;
    chat.start = start;
  }
  console.log(`  that chat, one exchange at a time: ${requests} requests, the start moved ${moves} times`);
  console.log(`\n${[...parts.facts, ...parts.texts].join("\n")}`);
}
