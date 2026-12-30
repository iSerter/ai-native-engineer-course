import assert from "node:assert/strict";
import { setTimeout } from "node:timers/promises";
import { test } from "node:test";
import * as z from "zod";
import { documents, people } from "../src/data.ts";
import type { ToolCall } from "../src/llm/types.ts";
import { defineTool, Registry, ToolProblem, type Session, type ToolRun } from "../src/tools/registry.ts";
import { draftTask, readDocument, searchDocuments, workspace } from "../src/tools/workspace.ts";

const mia = people.find((one) => one.id === "mia")!, omar = people.find((one) => one.id === "omar")!;
const session = (person = mia): Session => ({ person, documents, drafts: [], signal: new AbortController().signal });
const call = (name: string, args: unknown, id = "call_1"): ToolCall => ({ id, name, args });
async function run(registry: Registry, one: ToolCall, given = session()) {
  const runs: ToolRun[] = [], result = await registry.run(one, given, (line) => runs.push(line));
  assert.equal(runs.length, 1, "one line in the record for each call");
  return { ...result, record: runs[0]! };
}

test("the model gets the name, the description and the schema of every tool", () => {
  const sent = JSON.parse(JSON.stringify(workspace.definitions()));
  assert.deepEqual(sent.map((one: any) => one.name), ["search_documents", "read_document", "draft_task"]);
  for (const one of sent) {
    assert.deepEqual(Object.keys(one), ["name", "description", "schema"]);
    assert.equal(one.schema.additionalProperties, false);
  }
  assert.match(sent[2].schema.properties.title.description, /at most 12 words/);
  assert.deepEqual([searchDocuments, readDocument, draftTask].map((one) => one.kind), ["read", "read", "write"]);
});

test("a person reads the documents of their own team", async () => {
  const { text, error } = await run(workspace, call("read_document", { id: "D1" }));
  assert.equal(text, documents.find((one) => one.id === "D1")!.text);
  assert.equal(error, false);
  assert.match((await run(workspace, call("read_document", { id: "D4" }), session(omar))).text, /carrier/);
});

test("TODO 1: a document of another team doesn't exist, and the answer doesn't say more", async () => {
  const other = await run(workspace, call("read_document", { id: "D4" })), nothing = await run(workspace, call("read_document", { id: "D99" }));
  assert.equal(other.error, true);
  assert.equal(other.text.replaceAll("D4", "?"), nothing.text.replaceAll("D99", "?"));
  assert.match(other.text, /search_documents/, "it says what to do next");
  assert.doesNotMatch((await run(workspace, call("search_documents", { query: "carrier contract" }))).text, /D4/);
});

const draft = { title: "Find out why floor lamps arrive late", document: "D1", quote: "Most of them came from customers who ordered floor lamps" };
test("TODO 1: a draft needs a real quote from a document that the person can read", async () => {
  const mine = session();
  assert.equal((await run(workspace, call("draft_task", draft), mine)).error, false);
  for (const change of [{ quote: "Most customers hate us" }, { quote: "customers" }, { document: "D2" }, { document: "D4", quote: "We plan to leave our carrier in March" }]) {
    const { error, record } = await run(workspace, call("draft_task", { ...draft, ...change }), mine);
    assert.equal(error, true, JSON.stringify(change));
    assert.equal(record.result, "problem");
  }
  const other = await run(workspace, call("draft_task", { ...draft, document: "D4" }), mine), nothing = await run(workspace, call("draft_task", { ...draft, document: "D99" }), mine);
  assert.equal(other.text, nothing.text, "it doesn't say that D4 exists");
  assert.deepEqual(mine.drafts, [{ id: "T1", ...draft }]);
  await run(workspace, call("draft_task", { ...draft, title: "Call the carrier" }), mine);
  assert.deepEqual(mine.drafts.map((one) => one.id), ["T1", "T2"]);
});

const seen: unknown[] = [];
const echo = defineTool({ name: "echo", description: "d", kind: "read", args: z.object({ word: z.string().trim().max(5) }), run: ({ word }) => { seen.push(word); return word; } });
const broken = defineTool({ name: "broken", description: "d", kind: "read", args: z.object({}), run: () => { throw new Error("password=hunter2"); } });
const picky = defineTool({ name: "picky", description: "d", kind: "read", args: z.object({}), run: async () => { throw new ToolProblem("Try echo first."); } });
const small = new Registry([echo, broken, picky]);

test("a tool that isn't in the registry never runs", async () => {
  for (const name of ["delete_everything", "constructor", "toString", "__proto__", "", "Echo"]) {
    const { error, text, record } = await run(small, call(name, { word: "a" }));
    assert.equal(error, true, name);
    assert.match(text, /echo, broken, picky/, "the model hears which tools there are");
    assert.deepEqual([record.tool, record.result], ["?", "unknown tool"], "a name from the model isn't in our record");
  }
});

test("TODO 2: wrong arguments never reach a tool, and the model hears what is wrong", async () => {
  seen.length = 0;
  for (const args of [{ word: "too long" }, { word: 7 }, {}, null, "word", [], { Word: "a" }]) {
    const { error, text, record } = await run(small, call("echo", args));
    assert.equal(error, true, JSON.stringify(args));
    assert.equal(record.result, "bad arguments");
    assert.match(text, /word: |reply: |arguments: /);
  }
  assert.deepEqual(seen, []);
  assert.equal((await run(small, call("echo", { word: " hi ", extra: 1 }))).text, "hi", "the tool gets the checked arguments");
});

test("TODO 2: a tool that crashes gives an answer too, and our error stays with us", async () => {
  const crash = await run(small, call("broken", {}, "call_7"));
  assert.deepEqual([crash.id, crash.name, crash.error, crash.record.result], ["call_7", "broken", true, "crashed"]);
  assert(crash.text.length > 10);
  assert.doesNotMatch(crash.text, /hunter2/);
  assert.match(crash.record.error!, /hunter2/, "our own record says why");
  const problem = await run(small, call("picky", {}));
  assert.deepEqual([problem.text, problem.error, problem.record.result], ["Try echo first.", true, "problem"]);
});

test("TODO 3: no write starts after the request has ended", async () => {
  const { log, registry } = timed(), end = new AbortController();
  const work = registry.runAll([call("look", { n: 1, ms: 20 }), call("act", { n: 2, ms: 1 })], { ...session(), signal: end.signal }, () => {});
  end.abort();
  await work.catch(() => {});
  assert.deepEqual(log, ["start look 1", "end look 1"]);
});

/** Tools that write down when they start and end. */
function timed() {
  const log: string[] = [];
  const tool = (name: string, kind: "read" | "write") => defineTool({ name, description: "d", kind, args: z.object({ n: z.number(), ms: z.number() }), run: async ({ n, ms }) => { log.push(`start ${name} ${n}`); await setTimeout(ms); log.push(`end ${name} ${n}`); return `${name} ${n}`; } });
  return { log, registry: new Registry([tool("look", "read"), tool("act", "write"), broken]) };
}

test("TODO 3: reads run together, then writes run one after the other", async () => {
  const { log, registry } = timed();
  const results = await registry.runAll([call("act", { n: 1, ms: 30 }, "a"), call("look", { n: 2, ms: 40 }, "b"), call("act", { n: 3, ms: 1 }, "c"), call("look", { n: 4, ms: 10 }, "d")], session(), () => {});
  assert.deepEqual(log, ["start look 2", "start look 4", "end look 4", "end look 2", "start act 1", "end act 1", "start act 3", "end act 3"]);
  assert.deepEqual(results.map((one) => `${one.id} ${one.text}`), ["a act 1", "b look 2", "c act 3", "d look 4"], "in the order of the calls");
});

test("TODO 3: every call gets one answer, also if others fail or two are the same", async () => {
  const { registry } = timed();
  const same = call("look", { n: 1, ms: 1 }, "x"), results = await registry.runAll([same, call("broken", {}, "y"), call("nothing", {}, "z"), { ...same }], session(), () => {});
  assert.deepEqual(results.map((one) => [one.id, one.error]), [["x", false], ["y", true], ["z", true], ["x", false]]);
  assert.deepEqual(await registry.runAll([], session(), () => {}), []);
});
