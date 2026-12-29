#!/usr/bin/env node
/**
 * Compares two versions of a prompt on the 80 messages, case by case, and says if the change may be merged.
 * Run: node data/gate.mjs (instant, nothing to install, no model needed)
 *
 * readings.json holds what Claude Haiku 5.5 answered through Claude Code on 30 December 2026: 80 messages,
 * several runs for each prompt ("likely" ran once). costs.json holds what it cost. The prompts are in prompts.json. The messages come from module 2, lesson 2.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

const here = (path) => JSON.parse(readFileSync(join(import.meta.dirname, path), "utf8"));
export const cases = here("../../../../02-model-routing-economics/lessons/02-tiered-model-routing/data/replies.json");
export const runs = here("readings.json");
const KINDS = ["damaged", "late", "wrong_item", "changed_mind", "unclear"];

/** Did this happen in more than half of the runs? */
const mostly = (version, happened) => version.filter(happened).length > version.length / 2;

/**
 * Each version is a list of runs. A case broke if most runs were right before, and most are wrong now.
 * A wrong refund also blocks if most runs pay it now, and most didn't before. If it's fewer runs, it's a warning.
 * With `strict`, that warning blocks as well. That was our first rule, and it often blocked a prompt that hadn't changed.
 */
export function gate(old_version, new_version, { strict = false } = {}) {
  for (const version of [old_version, new_version]) {
    if (!version.length || version.some((run) => run.length !== cases.length || run.some((reason) => !KINDS.includes(reason)))) throw new Error("A run is missing or incomplete. Blocked.");
  }
  const all = cases.map((_, i) => i);
  const right = (version, i) => mostly(version, (run) => run[i] === cases[i].right_answer);
  const pays_wrongly = (i) => (run) => run[i] === "damaged" && cases[i].right_answer !== "damaged";
  const broke = all.filter((i) => right(old_version, i) && !right(new_version, i));
  const fixed = all.filter((i) => !right(old_version, i) && right(new_version, i));
  const paid = all.filter((i) => new_version.some(pays_wrongly(i)) && !old_version.some(pays_wrongly(i)));
  const new_payments = all.filter((i) => (mostly(new_version, pays_wrongly(i)) && !mostly(old_version, pays_wrongly(i))) || (strict && paid.includes(i)));
  const warnings = paid.filter((i) => !new_payments.includes(i));
  return { may_merge: broke.length === 0 && new_payments.length === 0, broke, fixed, new_payments, warnings };
}

if (process.argv[1] === import.meta.filename) {
  const versions = Object.fromEntries(Object.entries(Object.groupBy(Object.keys(runs), (name) => name.split("-")[0])).map(([name, list]) => [name, list.map((run) => runs[run])]));
  const old_version = versions.old.slice(0, 3), again = versions.old.slice(3);
  const same = versions.old.map((run) => versions.old.filter((other) => other.every((reason, i) => reason === run[i])).length);
  console.log(`Runs of the old prompt that are identical in all 80 answers: ${Math.max(...same)} of ${versions.old.length}`);
  console.log("Right answers in each run");
  for (const [name, version] of Object.entries(versions)) {
    const by_kind = KINDS.map((kind) => `${kind} ${version.map((run) => run.filter((reason, i) => cases[i].right_answer === kind && reason === kind).length).join("/")} of ${cases.filter((one) => one.right_answer === kind).length}`);
    console.log(`  ${name.padEnd(7)} ${version.map((run) => run.filter((reason, i) => reason === cases[i].right_answer).length).join(", ")} of 80; wrong refunds ${version.map((run) => run.filter((reason, i) => reason === "damaged" && cases[i].right_answer !== "damaged").length).join(", ")}`);
    console.log(`          ${by_kind.join(", ")}`);
  }

  const report = (title, before, after) => {
    const { may_merge, broke, fixed, new_payments, warnings } = gate(before, after);
    console.log(`\n${title}: ${may_merge ? "may be merged" : "BLOCKED"} (${fixed.length} fixed, ${broke.length} broke, ${new_payments.length} new wrong refunds)`);
    for (const [word, list] of [["fixed", fixed], ["broke", broke], ["new wrong refund", new_payments], ["warning, one wrong refund", warnings]]) for (const i of list) console.log(`  ${word}: ${cases[i].right_answer}, ${after.map((run) => run[i])}: ${cases[i].message}`);
  };
  report("Old prompt against itself, one run each", [versions.old[0]], [versions.old[1]]);
  if (again.length) report("Old prompt against itself, three runs each", old_version, again);

  // Is that luck? Try every way to split the six runs of the old prompt.
  const six = versions.old, ids = six.map((_, i) => i);
  const pairs = ids.flatMap((a) => ids.filter((b) => b !== a).map((b) => [[six[a]], [six[b]]]));
  const triples = ids.flatMap((a) => ids.filter((b) => b > a).flatMap((b) => ids.filter((c) => c > b).map((c) => [a, b, c])));
  const splits = triples.map((three) => [three.map((i) => six[i]), ids.filter((i) => !three.includes(i)).map((i) => six[i])]);
  const blocked = (list, how) => list.filter(([before, after]) => !gate(before, after, how).may_merge).length;
  console.log(`\nThe same prompt is blocked by mistake: one run each, ${blocked(pairs)} of ${pairs.length} pairs; three runs each, ${blocked(splits)} of ${splits.length} splits; with the strict rule, ${blocked(splits, { strict: true })} of ${splits.length}`);
  for (const name of ["sure", "words", "own"]) {
    const single = six.flatMap((before) => versions[name].map((after) => [[before], [after]]));
    const three = triples.map((list) => [list.map((i) => six[i]), versions[name]]);
    console.log(`"${name}" is blocked: one run each, ${blocked(single)} of ${single.length} pairs; three runs each, ${blocked(three)} of ${three.length} choices of old runs`);
  }
  console.log(`Lowest score of any run of the four versions that ran more than once: ${Math.min(...Object.values(versions).filter((version) => version.length >= 3).flat().map((run) => run.filter((reason, i) => reason === cases[i].right_answer).length))} of 80`);
  for (const name of Object.keys(versions).filter((name) => name !== "old")) report(`Old prompt against "${name}", ${versions[name].length} run(s) each`, old_version.slice(0, versions[name].length), versions[name]);
}
