#!/usr/bin/env node
/**
 * What five friendly messages tell us about a model, and what 80 tell us.
 * Run: node data/count.mjs (instant, nothing to install, no model needed)
 *
 * It uses the 80 messages and the saved replies from module 2, lesson 2. Two open models gave those
 * replies, one small (granite4:3b) and one large (gemma4:12b-it-qat). We wrote the messages and the right answers.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

const file = join(import.meta.dirname, "../../../../02-model-routing-economics/lessons/02-tiered-model-routing/data/replies.json");
export const cases = JSON.parse(readFileSync(file, "utf8"));
/** Only the reason counts here. We don't look at the quote. */
export const is_right = (model) => (one) => one[model].reason === one.right_answer;
const right = (list, model) => list.filter(is_right(model)).length;

/** The exact 95% range for the true share, if the cases were a random sample. */
export function range(k, n) {
  const at_most = (k, p) => {
    let term = (1 - p) ** n, sum = 0;
    for (let i = 0; i <= k; i++) {
      sum += term;
      term *= ((n - i) / (i + 1)) * (p / (1 - p));
    }
    return sum;
  };
  const solve = (too_low) => {
    let low = 0, high = 1;
    for (let i = 0; i < 60; i++) too_low((low + high) / 2) ? (low = (low + high) / 2) : (high = (low + high) / 2);
    return Math.round(low * 100);
  };
  return [k === 0 ? 0 : solve((p) => 1 - at_most(k - 1, p) < 0.025), k === n ? 100 : solve((p) => at_most(k, p) > 0.025)];
}
/** The chance that five cases picked at random are all right. */
function five_right(list, model) {
  let chance = 1;
  for (let i = 0; i < 5; i++) chance *= (right(list, model) - i) / (list.length - i);
  return Math.round(chance * 100);
}

if (process.argv[1] === import.meta.filename) {
  const five = cases.slice(0, 5);
  console.log(`The first five: small ${right(five, "small")} of 5, and they are all about: ${[...new Set(five.map((one) => one.right_answer))].join()}`);
  for (const { message } of five) console.log(`  ${message}`);

  console.log("\nAll of them, by right answer");
  for (const reason of ["damaged", "late", "wrong_item", "changed_mind", "unclear"]) {
    const list = cases.filter((one) => one.right_answer === reason);
    console.log(`  ${reason.padEnd(13)} ${String(list.length).padStart(2)} cases   small ${String(right(list, "small")).padStart(2)}   large ${String(right(list, "large")).padStart(2)}`);
  }
  console.log(`  ${"all".padEnd(13)} ${cases.length} cases   small ${right(cases, "small")}   large ${right(cases, "large")}`);

  const said = {};
  for (const one of cases) if (one.right_answer === "unclear" && !is_right("small")(one)) {
    const reason = one.small.end === "complete" ? one.small.reason : "cut off";
    said[reason] = (said[reason] ?? 0) + 1;
  }
  console.log("\nWhat the small model said when it missed an unclear message:", said);
  const wrong_item = cases.filter((one) => one.small.reason === "wrong_item");
  console.log(`It said wrong_item ${wrong_item.length} times, and ${wrong_item.filter((one) => !is_right("small")(one)).length} of those were wrong`);

  const clear = cases.filter((one) => ["damaged", "late", "wrong_item"].includes(one.right_answer));
  console.log(`\nChance that the small model gets five random cases right: ${five_right(cases, "small")}%`);
  console.log(`The same, if we pick only from damaged, late and wrong_item: ${five_right(clear, "small")}%`);

  console.log("\nWhat a score can mean (95% range)");
  for (const [k, n] of [[5, 5], [20, 20], [49, 80], [75, 80]]) console.log(`  ${k} of ${n}: between ${range(k, n).join("% and ")}%`);

  console.log("\nWrong for the small model, and the right answer was unclear");
  for (const one of cases.filter((one) => one.right_answer === "unclear" && !is_right("small")(one))) console.log(`  ${one.small.reason ?? one.small.end}: ${one.message}`);
}
