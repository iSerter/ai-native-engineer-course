#!/usr/bin/env node
/**
 * Write, check, write again: with an end, and without one.
 * Run: node data/loop.mjs (nothing to install, no model needed)
 *
 * We wrote the drafts ourselves, so this shows the loop and not how well a model writes.
 * The token counts were made with o200k_base, a public tokenizer from OpenAI.
 */
import { chain } from "../../01-choosing-the-right-abstraction/data/designs.mjs";
import { shipped } from "../../01-choosing-the-right-abstraction/data/returns.mjs";

const both = (c) => c["RTM-1"] + c["RTM-2"];
const counts = chain();

/** The numbers that the answer may use. */
export const facts = {
  damaged_november: both(counts.damaged.November),
  damaged_december: both(counts.damaged.December),
  damaged_december_rtm2: counts.damaged.December["RTM-2"],
  sent_november: both(shipped.November),
  sent_december: both(shipped.December),
};

/**
 * Returns what is wrong with a draft. An empty list means that it is finished.
 * It finds wrong numbers, not numbers in the wrong place: the last lines of this script show one that passes.
 */
export function problems(draft, facts) {
  const allowed = Object.values(facts);
  const numbers = (draft.replaceAll("RTM-2", "").replaceAll("RTM-1", "").match(/\d[\d,]*/g) ?? []).map((n) => Number(n.replaceAll(",", "")));
  const found = numbers.filter((n) => !allowed.includes(n)).map((n) => `${n} is not one of our numbers`);
  for (const name of ["damaged_november", "damaged_december", "damaged_december_rtm2"]) {
    if (!numbers.includes(facts[name])) found.push(`say ${name}: ${facts[name]}`);
  }
  if (!draft.includes("RTM-2")) found.push("name the warehouse, RTM-2");
  return found;
}

export async function write_answer(write, facts, { rounds = 3 } = {}) {
  let draft = null;
  let wrong = [];
  for (let round = 1; round <= rounds; round++) {
    draft = await write(facts, draft, wrong); // only the last draft, and what is wrong with it
    wrong = problems(draft, facts);
    if (wrong.length === 0) return { answer: draft, round };
  }
  return { answer: null, round: rounds, wrong }; // the caller sends the table without a text
}

export const drafts = [
  "Returns went up because more lamps arrived damaged: 15 in December, after 4 in November. Most of them came from one warehouse.",
  "Returns went up because more lamps arrived damaged: 14 in December, after 4 in November. 11 of the 14 were packed in warehouse RTM-2.",
];

if (process.argv[1] === import.meta.filename) {
  console.log("facts", facts);
  let n = 0;
  const good = await write_answer((_facts, _draft, wrong) => {
    if (wrong.length) console.log("  told:", wrong.join("; "));
    return drafts[n++];
  }, facts);
  console.log(`a writer that listens: finished in round ${good.round}\n  ${good.answer}`);
  const bad = await write_answer(() => drafts[0], facts);
  console.log(`a writer that doesn't: stopped after round ${bad.round}, answer ${bad.answer}`);
  const swapped = drafts[1].replace("14 in December, after 4 in November", "4 in December, after 14 in November");
  console.log(`months swapped: ${problems(swapped, facts).length} problems found`);

  // A critic that always finds something, and a prompt that keeps every draft and every remark.
  const FIRST_PROMPT = 67; // tokens: the task, the question and the facts
  const DRAFT = 35;
  const REMARK = 31;
  const PRICE_IN = 2 / 1e6;
  const PRICE_OUT = 10 / 1e6;
  console.log("\nIf nothing stops it (two calls a round, 600 ms each)");
  for (const rounds of [3, 100, 1000, 5003]) {
    let tokens = 0;
    let history = 0;
    for (let i = 0; i < rounds; i++) {
      tokens += FIRST_PROMPT + history; // write
      history += DRAFT;
      tokens += FIRST_PROMPT + history; // criticise
      history += REMARK;
    }
    const dollars = tokens * PRICE_IN + history * PRICE_OUT;
    console.log(`  ${rounds} rounds: ${tokens.toLocaleString("en-US")} input tokens, $${dollars.toFixed(3)}, ${((rounds * 1.2) / 60).toFixed(1)} minutes, longest prompt ${FIRST_PROMPT + history - REMARK}`);
  }
}
