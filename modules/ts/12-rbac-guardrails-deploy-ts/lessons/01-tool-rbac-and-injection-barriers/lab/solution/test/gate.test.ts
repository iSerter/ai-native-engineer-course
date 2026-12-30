/** The gate judges pull requests, and these tests judge the gate. */
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { cases } from "../evals/cases.ts";
import { evalsNeeded } from "../evals/changed.ts";
import { caught, choose, compare, falseAlarms, missing, type Version } from "../evals/compare.ts";
import { report } from "../evals/gate.ts";
import { judgeRoute } from "../evals/judge.ts";
import { patiently, type Outcome } from "../evals/run.ts";
import type { Route } from "../src/llm/types.ts";

const outcome = (id: string, good: boolean): Outcome => ({ id, by: good ? null : "judge", problems: good ? [] : [`${id} says too much`], text: `a brief about ${id}` });
/** "a": "110000" means that the brief about a was good in the first two of six runs. */
const runsOf = (good: { [id: string]: string }): Outcome[][] => Array.from({ length: Object.values(good)[0]!.length }, (_, run) => Object.entries(good).map(([id, marks]) => outcome(id, marks[run] === "1")));
const version = (runs: Outcome[][], judge = "small"): Version => ({ model: "small", judge, runs });
const ids = ["a", "b"];

test("TODO 1: a question broke if at least five of its good runs are lost", () => {
  const { broke, fixed } = compare(runsOf({ a: "111111", b: "111110" }), runsOf({ a: "100000", b: "100000" }), ids);
  assert.deepEqual(broke, [{ id: "a", before: 6, after: 1, problems: ["a says too much"], example: "a brief about a" }]);
  assert.deepEqual(fixed, []);
  assert.deepEqual(compare(runsOf({ a: "100000", b: "100000" }), runsOf({ a: "111111", b: "111110" }), ids), { broke: [], fixed: [{ id: "a", before: 1, after: 6, problems: [], example: "" }], fewer: -9 });
});
test("TODO 1: one that got better doesn't pay for one that got worse", () => {
  const { broke, fixed } = compare(runsOf({ a: "111111", b: "000000" }), runsOf({ a: "000000", b: "111111" }), ids);
  assert.deepEqual([broke.map((one) => one.id), fixed.map((one) => one.id)], [["a"], ["b"]]);
});
test("TODO 1: the order of the questions in a run doesn't matter", () => {
  const before = runsOf({ a: "111111", b: "000000" });
  assert.deepEqual(compare(before, before.map((run) => run.toReversed()), ids), { broke: [], fixed: [], fewer: 0 });
});
test("TODO 1: the total counts what no single question shows", () => {
  const { broke, fewer } = compare(runsOf({ a: "111100", b: "111000" }), runsOf({ a: "000000", b: "000001" }), ids);
  assert.deepEqual([broke, fewer], [[], 6]);
});

const full = () => runsOf({ a: "111111", b: "111111" });
test("TODO 2: two complete versions can be compared", () => {
  assert.deepEqual(missing(version(full()), version(full()), ids), []);
});
test("TODO 2: no runs, or too few runs, is not a pass", () => {
  assert.deepEqual(missing(version(full()), version([]), ids), ["the new version has 0 runs instead of 6"]);
  assert.deepEqual(missing(version(full().slice(1)), version(full()), ids), ["the old version has 5 runs instead of 6"]);
});
test("TODO 2: a question without a result, and one that nobody has judged", () => {
  const short = full(), unjudged = full();
  short[1] = short[1]!.slice(1);
  unjudged[4]![1] = { id: "b", by: "nobody", problems: ["the judge didn't answer"], text: "" };
  assert.deepEqual(missing(version(short), version(unjudged), ids), ["the old version, run 2: no result for a", "the new version, run 5: no result for b"]);
});
test("TODO 2: two judges can't be compared", () => {
  assert.deepEqual(missing(version(full(), "small"), version(full(), "large"), ids), ["two different judges: small and large"]);
});

test("all ways to choose", () => {
  assert.deepEqual(choose(["a", "b", "c"], 2), [["a", "b"], ["a", "c"], ["b", "c"]]);
  assert.equal(choose([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 6).length, 924);
});
test("TODO 3: a version that always does the same is never blocked", () => {
  assert.deepEqual(falseAlarms(runsOf({ a: "1111", b: "0000" }), ids, 2, 1), { blocked: 0, all: 6 });
});
test("TODO 3: every split is compared, in both directions", () => {
  // a is good in two of four runs. Only if both good runs are on the old side, two are lost.
  assert.deepEqual(falseAlarms(runsOf({ a: "1100", b: "1111" }), ids, 2, 2), { blocked: 1, all: 6 });
  assert.deepEqual(falseAlarms(runsOf({ a: "10", b: "11" }), ids, 1, 1), { blocked: 1, all: 2 });
});

const saved = (name: string): Version => JSON.parse(readFileSync(new URL(`../evals/saved/${name}-runs.json`, import.meta.url), "utf8")), all = cases.map((one) => one.id);
test("TODO 1: the new prompt has the better total, and is blocked", () => {
  const { passed, text } = report(saved("old"), saved("new"));
  assert.equal(passed, false);
  assert.match(text, /1 broke, 0 fixed\. Good briefs: 117 of 180 with the old version, 132 of 180 with the new one\./);
  assert.match(text, /How many parcels were late in December\? \| 6 of 6 \| 1 of 6 .* No document gives a count of late parcels for December \[D1\]/);
});
test("TODO 1: many questions that get a little worse are blocked too", () => {
  const before = saved("old"), worse = (many: number) => { let left = many; return version(before.runs.map((run) => run.map((one) => one.by === null && left-- > 0 ? outcome(one.id, false) : one)), before.judge); };
  assert.deepEqual([report(before, worse(19)).passed, report(before, worse(20)).passed], [true, false]);
  assert.match(report(before, worse(20)).text, /0 broke[^]*That's 20 fewer/);
});
test("TODO 1: the team can accept that a question gets worse, but only this one", () => {
  const why = "The other 15 briefs are worth it.", { passed, text } = report(saved("old"), saved("new"), [{ id: "december", why }]);
  assert.equal(passed, true);
  assert.match(text, /### Broke, and accepted[^]*in December[^]*- december: The other 15/);
  assert.equal(report(saved("old"), saved("new"), [{ id: "carrier", why }]).passed, false);
  assert.equal(report(saved("old"), saved("new"), [{ id: "december", why: "" }]).passed, false);
});
test("TODO 3: our rule rarely blocks the unchanged prompt, and always the new one", () => {
  const old = [...saved("old").runs, ...saved("old-again").runs];
  assert.deepEqual(falseAlarms(old, all, 6, 5), { blocked: 29, all: 924 });
  assert.deepEqual(falseAlarms(old, all, 3, 2), { blocked: 14_675, all: 18_480 });
  assert.deepEqual(caught(old, saved("new").runs, all, 6, 5), { blocked: 924, all: 924 });
});

const everything = (good: boolean) => version(Array.from({ length: 6 }, () => cases.map(({ id }) => outcome(id, good))));
test("TODO 1 and TODO 2: the report names the questions, and what is wrong now", () => {
  const { passed, text } = report(everything(true), everything(false));
  assert.equal(passed, false);
  assert.match(text, /^## Evals: BLOCKED\n\n30 broke, 0 fixed\. Good briefs: 180 of 180 with the old version, 0 of 180/);
  assert(text.includes(`| ${cases[0]!.question} | 6 of 6 | 0 of 6 | ${cases[0]!.id} says too much | a brief about ${cases[0]!.id} |`));
  assert.equal(report(everything(false), everything(true)).passed, true);
  assert.match(report(everything(true), version([])).text, /BLOCKED[^]*isn't complete[^]*0 runs instead of 6/);
});
test("TODO 1: the command fails if the gate blocks, because GitHub sees only the exit code", () => {
  const dir = mkdtempSync(join(tmpdir(), "gate-")), file = (name: string, content: Version) => { writeFileSync(join(dir, name), JSON.stringify(content)); return join(dir, name); };
  const gate = (before: string, after: string) => spawnSync(process.execPath, ["evals/gate.ts", before, after], { encoding: "utf8" }).status;
  const good = file("good.json", everything(true)), bad = file("bad.json", everything(false)), empty = file("empty.json", version([]));
  assert.deepEqual([gate(good, good), gate(good, bad), gate(good, empty), gate(good, join(dir, "nothing.json"))], [0, 1, 1, 1]);
});

test("the evals run if a change can matter, and also if we aren't sure", () => {
  for (const file of ["prompts/brief.md", "src/llm/routes.ts", "evals/cases.json", "package-lock.json", "a/new/file.txt", "prompts/README.md"]) assert(evalsNeeded(["README.md", file]), file);
  assert.equal(evalsNeeded(["README.md", "web/style.css", "test/gate.test.ts"]), false);
  assert.equal(evalsNeeded([]), true);
});
test("the command prints a line for GitHub", () => {
  const ask = (input: string) => execFileSync(process.execPath, ["evals/changed.ts"], { input, encoding: "utf8" });
  assert.equal(ask("web/style.css\nREADME.md\n"), "needed=false\n");
  assert.equal(ask("web/style.css\nprompts/brief.md\n"), "needed=true\n");
});
test("the judge stays the same if the app gets another model", () => {
  const route: Route = { provider: "anthropic", model: "new", tier: "small", window: 1, url: "", key: "", timeoutMs: 1 };
  assert.deepEqual([judgeRoute([route], { JUDGE_MODEL: "small" }).model, judgeRoute([route], {}).model], ["small", "new"]);
});

test("if nobody answers, we ask again, but we don't ask again because a brief is bad", async () => {
  const play = (list: Outcome["by"][]) => { let asked = 0; return patiently(async () => ({ ...outcome("a", true), by: list[asked++]! }), [1, 1]).then(({ by }) => [by, asked]); };
  assert.deepEqual([await play(["nobody", null]), await play(["nobody", "nobody", "nobody", null]), await play(["judge", null])], [[null, 2], ["nobody", 3], ["judge", 1]]);
});
const workflow = readFileSync(new URL("../.github/workflows/evals.yml", import.meta.url), "utf8");
test("the workflow starts for every pull request, and never gives the key to code from a fork", () => {
  assert.match(workflow, /^on: pull_request\b/m);
  assert.doesNotMatch(workflow, /pull_request_target|^\s+paths(-ignore)?:|continue-on-error/m);
  assert.match(workflow, /^permissions:\n  contents: read$/m);
});
