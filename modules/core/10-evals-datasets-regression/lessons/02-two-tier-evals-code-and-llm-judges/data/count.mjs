#!/usr/bin/env node
/**
 * How well do code checks and a model judge find the mistakes that we planted?
 * Run: node data/count.mjs (instant, nothing to install, no model needed)
 *
 * The judge was Claude Haiku 5.5, called through Claude Code on 30 December 2026, once for each letter and run.
 * Its replies are in judge-replies.json. The questions are in prompts.mjs.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { failed_checks } from "./checks.mjs";
import { letters, new_letters } from "./letters.mjs";

const load = (name) => JSON.parse(readFileSync(join(import.meta.dirname, name), "utf8"));
const replies = load("judge-replies.json"), usage = load("usage.json");
/** The question that should get the "no" for each planted mistake. */
const RULE = { "promises a date": "offer", "promises a gift": "offer", "blames the customer": "our_fault", "doesn't say what to check": "check", "plays it down": "honest" };
const list_for = (run) => (run.endsWith("new") ? new_letters : letters);
const count = (list, stops) => {
  const bad = list.filter((one) => one.mistake), fine = list.filter((one) => !one.mistake);
  return `stops ${bad.filter(stops).length} of ${bad.length} bad letters, and ${fine.filter(stops).length} of ${fine.length} good ones`;
};

if (process.argv[1] === import.meta.filename) {
  const need_reading = letters.filter((one) => one.find === "judge");
  console.log("One score for everything (4 or 5 is sent)");
  for (const run of ["score-1", "score-2", "score-3"]) {
    const score = (one) => replies[run][one.order].score;
    console.log(`  ${run}: ${count(letters, (one) => score(one) < 4)}`);
    console.log(`     sent with a mistake: ${letters.filter((one) => one.mistake && score(one) >= 4).map((one) => `${one.order}, ${one.mistake}, score ${score(one)}`)}; good letters with a 4: ${letters.filter((one) => !one.mistake && score(one) === 4).length}`);
  }
  const scores = (one) => ["score-1", "score-2", "score-3"].map((run) => replies[run][one.order].score);
  console.log(`  ${letters.filter((one) => new Set(scores(one)).size > 1).length} of 40 letters got different scores in three runs, and ${letters.filter((one) => new Set(scores(one).map((score) => score >= 4)).size > 1).length} crossed the line`);
  console.log(`  the averages: ${[0, 1, 2].map((run) => (letters.reduce((sum, one) => sum + scores(one)[run], 0) / letters.length).toFixed(2)).join(", ")}`);

  console.log("\nCode checks");
  console.log(`  ${count(letters, (one) => failed_checks(one).length > 0)}; ${need_reading.filter((one) => failed_checks(one).length).length} of the ${need_reading.length} that somebody has to read`);

  console.log("\nThe judge with four questions, for the letters that passed the code checks");
  for (const run of ["four-1", "four-1-new", "clearer-1", "clearer-2", "clearer-3", "clearer-1-new", "clearer-2-new", "clearer-3-new"]) {
    const list = list_for(run).filter((one) => !failed_checks(one).length);
    const says_no = (one) => Object.entries(replies[run][one.order]).filter(([, [answer]]) => answer !== "yes");
    const bad = list.filter((one) => one.mistake);
    const right_rule = bad.filter((one) => replies[run][one.order][RULE[one.mistake]][0] !== "yes");
    console.log(`  ${run.padEnd(13)} ${count(list, (one) => says_no(one).length > 0)}; the right rule was named for ${right_rule.length} of ${bad.length}`);
    for (const one of bad.filter((one) => !right_rule.includes(one))) console.log(`     stopped for another reason: ${one.order}, ${one.mistake}, but the judge said ${says_no(one).map(([rule, [, words]]) => `${rule}, "${words}"`)}`);
    for (const one of list.filter((one) => !one.mistake && says_no(one).length)) console.log(`     good, but stopped: ${one.order}, ${says_no(one).map(([rule, [, words]]) => `${rule}, "${words}"`)}`);
  }

  let quotes = 0, real = 0, no = 0, real_no = 0;
  for (const [run, by_order] of Object.entries(replies)) {
    if (run.startsWith("score")) continue;
    for (const one of list_for(run)) for (const [answer, words] of Object.values(by_order[one.order])) {
      if (words === "nothing") continue;
      quotes++;
      real += one.letter.includes(words);
      if (answer !== "yes") {
        no++;
        real_no += one.letter.includes(words);
      }
    }
  }
  console.log(`\nWords that the judge copied: ${quotes}. Found in the letter word for word: ${real}`);
  console.log(`For the answer no: ${real_no} of ${no}`);

  const runs = Object.entries(usage).filter(([run]) => run.startsWith("clearer")).map(([, one]) => one);
  const sum = (field) => runs.reduce((total, one) => total + one[field], 0);
  const [tokens_in, tokens_out] = [sum("tokens_in") / sum("letters"), sum("tokens_out") / sum("letters")];
  console.log(`\nTokens for one letter, clearer questions: ${Math.round(tokens_in)} in (with the text that Claude Code adds) and ${Math.round(tokens_out)} out (with thinking)`);
  console.log(`1,000 letters at $0.10 and $0.50 per million tokens: $${((tokens_in * 0.1 + tokens_out * 0.5) / 1000).toFixed(2)}`);
}
