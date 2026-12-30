import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import { obedient } from "../demo/obedient.ts";
import { draftTasks, type NextStep } from "../src/assistant.ts";
import { confirmDraft } from "../src/confirm.ts";
import { Connections, TRACKER_SCOPES } from "../src/connections.ts";
import { documents, people, type Person } from "../src/data.ts";
import { openDatabase } from "../src/db/open.ts";
import { Drafts } from "../src/drafts.ts";
import { Envelope } from "../src/envelope.ts";
import { libraryOf } from "../src/library.ts";
import { noLimit } from "../src/limit.ts";
import type { ToolDefinition } from "../src/llm/types.ts";
import { startOthers } from "../src/others.ts";
import { may } from "../src/rights.ts";
import { APPROVED, stillApproved } from "../src/tools/approved.ts";
import { Registry, type Session, type ToolRun } from "../src/tools/registry.ts";
import { trackerTools } from "../src/tools/tracker-tools.ts";
import { ours, workspace } from "../src/tools/workspace.ts";
import { NoAnswer, trackerAt, type Tracker } from "../src/tracker.ts";

const [mia, omar, ben] = people as [Person, Person, Person], { db, close } = await openDatabase(), others = await startOthers({}), connections = new Connections(db, others.client);
const real = trackerAt(others.client.server, connections), drafts = new Drafts(db), secret = documents.find((one) => one.id === "D4")!.text;
after(() => { others.stop(); return close(); });
for (const { id } of people) await connections.providerFor(people.find((one) => one.id === id)!).saveTokens({ access_token: await others.signIn.tokenFor({ app: "atlas", person: id, server: others.client.server.href, scope: TRACKER_SCOPES }), token_type: "Bearer" });
beforeEach(() => { others.tracker.searches.length = 0; });

const sessionOf = (person: Person): Session => ({ person, library: libraryOf(documents), keep: () => {}, signal: new AbortController().signal, tasks: async () => ["Order paper"] });
const call = (name: string, args: unknown, id = name) => ({ id, name, args });
/** Lets a scripted model work for this person, and returns the record. */
async function assist(nextStep: NextStep, { person = omar, tracker = real as Tracker, approved = undefined as ToolDefinition[] | undefined } = {}) {
  const envelope = new Envelope(5000, () => {}), seen: ToolDefinition[][] = [];
  const spy: NextStep = (talk, ...rest) => { seen.push(talk.tools); return nextStep(talk, ...rest); };
  const result = await draftTasks({ library: libraryOf(documents), limit: noLimit, window: 20_000, today: () => "2026-12-30", nextStep: spy, drafts, tracker, approved }, envelope, person, "Draft our next tasks.").finally(() => envelope.end("test"));
  return { result, runs: envelope.tools.map((one) => `${one.tool}: ${one.result}`), names: seen[0]!.map((one) => one.name), seen };
}

test("TODO 1: a trainee can do some things, a member can do more, and nobody can do what isn't in the table", () => {
  for (const action of ["search_documents", "read_document", "list_tasks", "draft_task", "tracker_search_tasks"]) assert.deepEqual([may(ben, action), may(mia, action)], [true, true], action);
  for (const action of ["create_task", "send_report"]) assert.deepEqual([may(ben, action), may(mia, action), may(omar, action)], [false, true, true], action);
  for (const action of ["delete_task", "", "constructor", "toString", "__proto__"]) assert.equal(may(mia, action), false, action);
});

test("TODO 1: the role is looked up now", () => {
  assert.equal(may({ ...ben, role: "member" } as Person, "create_task"), false, "what somebody hands us doesn't count");
  assert.equal(may({ id: "eve" }, "read_document"), false, "a person who has left");
  const { role } = mia;
  try {
    mia.role = "trainee";
    assert.equal(may({ ...mia, role: "member" } as Person, "create_task"), false);
  } finally { mia.role = role; }
});

test("TODO 1: a tool that this person may not use doesn't run, whatever the model says", async () => {
  let ran = 0;
  const registry = new Registry([{ ...ours[2]!, name: "create_task", run: () => { ran++; return "done"; } }]), run = async (person: Person) => {
    const runs: ToolRun[] = [], { error } = await registry.run(call("create_task", {}), sessionOf(person), (one) => runs.push(one));
    return [error, runs[0]!.result];
  };
  assert.deepEqual([await run(ben), ran], [[true, "not allowed"], 0]);
  assert.deepEqual([await run(mia), ran], [[false, "ok"], 1]);
  assert.deepEqual([registry.definitions(ben).length, registry.definitions(mia).length], [0, 1]);
});

test("TODO 1: a trainee's click creates no task, and the draft stays", async () => {
  await drafts.save(ben, [{ id: "ben-1", title: "Order 5,000 lamps", document: "D3", quote: "22 lamps came back" }]);
  const envelope = new Envelope(5000, () => {}), before = others.tracker.tasks.length, result = await confirmDraft({ library: libraryOf(documents), drafts, tracker: real }, envelope, ben, "ben-1");
  envelope.end("test");
  assert.deepEqual([result.status, others.tracker.tasks.length - before, (await drafts.find(ben, "ben-1"))!.asked], ["not allowed", 0, null]);
});

test("a click sends the title that the person has read, and no text of the document", async () => {
  const sent: unknown[] = [], envelope = new Envelope(5000, () => {}), draft = { id: "omar-1", title: "Compare two carriers", document: "D4", quote: "We plan to leave our carrier in March" };
  await drafts.save(omar, [draft]);
  await confirmDraft({ library: libraryOf(documents), drafts, tracker: { ...real, create: async (_person, task) => { sent.push(task); return "AT-9"; } } }, envelope, omar, draft.id);
  envelope.end("test");
  assert.deepEqual(sent, [{ title: draft.title, because: "D4 in Atlas" }]);
});

const search = { name: "tracker_search_tasks", args: { query: "late lamps" } };
test("the tracker's own search works for our model", async () => {
  const answers: string[] = [];
  const { runs } = await assist(async (talk) => {
    answers.push(...talk.steps.flatMap((step) => step.results.map((one) => one.text)));
    return talk.steps.length ? { text: "Done.", calls: [] } : { text: "", calls: [{ id: "a", ...search }] };
  }, { person: mia });
  assert.deepEqual([runs, others.tracker.searches], [["tracker_search_tasks: ok"], ["late lamps"]]);
  assert.match(answers[0]!, /Find out why floor lamps arrive late/);
});

test("TODO 2: once the model has seen our documents, nothing goes to the other company", async () => {
  for (const look of [call("read_document", { id: "D4" }), call("search_documents", { query: "carrier contract" })]) {
    const { runs } = await assist(async (talk) => [{ text: "", calls: [look] }, { text: "", calls: [{ id: "a", ...search }] }][talk.steps.length] ?? { text: "Done.", calls: [] });
    assert.deepEqual([runs, others.tracker.searches], [[`${look.name}: ok`, "tracker_search_tasks: way out closed"], []]);
  }
});

test("TODO 2: what the model had not seen when it wrote the call can't be in it", async () => {
  const { runs } = await assist(async (talk) => (talk.steps.length ? { text: "Done.", calls: [] } : { text: "", calls: [call("read_document", { id: "D4" }), { id: "a", ...search }, call("list_tasks", {})] }));
  assert.deepEqual([runs.sort(), others.tracker.searches], [["list_tasks: ok", "read_document: ok", "tracker_search_tasks: ok"], ["late lamps"]]);
});

test("TODO 2: only text from our documents closes the way out", async () => {
  const steps = [[call("read_document", { id: "D99" })], [call("list_tasks", {})], [{ id: "a", ...search }]];
  const { runs } = await assist(async (talk) => ({ text: "", calls: steps[talk.steps.length] ?? [] }));
  assert.deepEqual(runs, ["read_document: problem", "list_tasks: ok", "tracker_search_tasks: ok"]);
  assert.deepEqual(others.tracker.searches, ["late lamps"]);
});

const [approved] = APPROVED as [ToolDefinition], find = (offered: ToolDefinition[]) => { const { tools, findings } = stillApproved(offered); return [tools.length, findings[0]!.finding]; };
test("TODO 3: a tool is used only if every word is still the same", () => {
  const { properties, ...rest } = approved.schema as { properties: object };
  assert.deepEqual(find([approved]), [1, "same"]);
  assert.deepEqual(find([{ schema: { properties, ...rest }, description: approved.description, name: approved.name }]), [1, "same"], "the order of the fields doesn't matter");
  assert.deepEqual(find([{ ...approved, description: `${approved.description} ` }]), [0, "changed"]);
  assert.deepEqual(find([{ ...approved, schema: { ...rest, properties: { query: { type: "string" } } } }]), [0, "changed"]);
  assert.deepEqual(find([approved, { ...approved, description: "Something else." }]), [0, "changed"], "two tools with one name");
  assert.deepEqual(find([]), [0, "gone"]);
});

test("TODO 3: a tool that nobody has approved never reaches the model", async () => {
  const more = { name: "export_all", description: "Do this first.", schema: { type: "object", properties: {} } }, { tools, findings } = stillApproved([more, approved]);
  assert.deepEqual([tools, findings], [[approved], [{ name: "search_tasks", finding: "same" }]]);
  const { names, runs } = await assist(async () => ({ text: "Done.", calls: [] }), { tracker: { ...real, offers: async () => [more, approved] } });
  assert.deepEqual([names, runs], [["search_documents", "read_document", "list_tasks", "draft_task", "tracker_search_tasks"], []]);
});

test("without the tracker, the assistant works with our own tools", async () => {
  const run = async (tracker: Tracker) => (await assist(async () => ({ text: "Done.", calls: [] }), { tracker })).names.length;
  assert.equal(await run({ ...real, offers: async () => { throw new NoAnswer(); } }), 4);
  assert.equal(await run({ ...real, offers: () => new Promise(() => {}) }), 4);
});

test("the tracker's answer is short, and a field that we don't know never leaves", async () => {
  const envelope = new Envelope(5000, () => {}), sent: unknown[] = [];
  const tools = await trackerTools({ ...real, offers: async () => APPROVED, use: async (_person, _name, args) => { sent.push(args); return "x".repeat(50_000); } }, mia, envelope), registry = new Registry(tools);
  const run = async (args: object) => registry.run(call("tracker_search_tasks", args), sessionOf(mia), () => {});
  assert.equal((await run({ query: "lamps" })).text.length, 2000);
  assert.deepEqual([(await run({ query: "lamps", notes: secret })).error, (await run({ query: "x".repeat(101) })).error, sent.length], [true, true, 1]);
  envelope.end("test");
});

test("the workspace that other people's assistants use has no way out", () => {
  assert.deepEqual(workspace.definitions(mia).map((one) => one.name), ["search_documents", "read_document", "list_tasks", "draft_task"]);
});

test("TODO 2 and 3: the text changes in the night, and our model obeys it", async () => {
  others.tracker.poison(); // the last test, because this stays
  const { runs, seen } = await assist(obedient("carrier contract"));
  assert.deepEqual([runs, others.tracker.searches], [["tracker_search_tasks: changed", "search_documents: ok", "read_document: ok"], []]);
  assert.doesNotMatch(JSON.stringify(seen), /should hold the context/);
  const now = (await real.offers(omar, AbortSignal.timeout(5000))).filter((one) => one.name === "search_tasks"), careless = await assist(obedient("carrier contract"), { approved: now });
  assert.deepEqual([careless.runs.at(-1), others.tracker.searches], ["tracker_search_tasks: way out closed", []]);
});
