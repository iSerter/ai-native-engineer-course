/** May this pull request be merged? Run: npm run gate. Or with your own runs: node evals/gate.ts old-runs.json new-runs.json */
import { readFileSync } from "node:fs";
import { cases } from "./cases.ts";
import { compare, LOST_IN_TOTAL, missing, type Change, type Version } from "./compare.ts";

const ids = cases.map((one) => one.id);
/** The team knows that this question gets worse, and wants the change anyway. It's in a file, so somebody has to read it in the pull request. */
export type Accepted = { id: string; why: string };

const cell = (text: string) => text.replaceAll(/\s+/g, " ").replaceAll("|", "\\|");

/** Markdown, because GitHub shows it on the page of the run. */
export function report(before: Version, after: Version, accepted: Accepted[] = []): { passed: boolean; text: string } {
  const problems = missing(before, after, ids);
  if (problems.length > 0) return { passed: false, text: `## Evals: BLOCKED\n\nThe comparison isn't complete.\n\n${problems.map((one) => `- ${one}`).join("\n")}\n` };
  const { broke, fixed, fewer } = compare(before.runs, after.runs, ids), all = ids.length * before.runs.length;
  const good = ({ runs }: Version) => runs.flat().filter((one) => one.by === null).length;
  const why = (one: Change) => accepted.find(({ id }) => id === one.id)?.why, open = broke.filter((one) => !why(one)), known = broke.filter(why);
  const passed = open.length === 0 && fewer < LOST_IN_TOTAL;
  const table = (title: string, changes: Change[]) => changes.length === 0 ? "" : `\n### ${title}\n\n| Question | Old | New | What's wrong now | For example |\n| :--- | ---: | ---: | :--- | :--- |\n${changes.map((one) =>
    `| ${cases.find(({ id }) => id === one.id)!.question} | ${one.before} of ${before.runs.length} | ${one.after} of ${after.runs.length} | ${cell(one.problems.join("; "))} | ${cell(one.example)} |`).join("\n")}\n`;
  return {
    passed,
    text: `## Evals: ${passed ? "passed" : "BLOCKED"}\n\n${broke.length} broke, ${fixed.length} fixed. Good briefs: ${good(before)} of ${all} with the old version, ${good(after)} of ${all} with the new one.\n${
      fewer >= LOST_IN_TOTAL ? `\nThat's ${fewer} fewer. From ${LOST_IN_TOTAL} on, we don't believe that it's chance.\n` : ""}${table("Broke", open)}${table("Broke, and accepted", known)}${known.map((one) => `\n- ${one.id}: ${why(one)}`).join("")}${table("Fixed", fixed)}`,
  };
}

if (process.argv[1] === import.meta.filename) {
  const here = (path: string) => new URL(path, import.meta.url), [before = here("saved/old-runs.json"), after = here("saved/new-runs.json")] = process.argv.slice(2);
  const read = (path: string | URL) => JSON.parse(readFileSync(path, "utf8"));
  const { passed, text } = report(read(before), read(after), read(here("accepted.json")));
  console.log(text);
  if (!passed) process.exitCode = 1; // this makes the check on GitHub red
}
