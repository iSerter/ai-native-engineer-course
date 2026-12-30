import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { after, test } from "node:test";
import { sql } from "drizzle-orm";
import { people } from "../src/data.ts";
import { Drafts } from "../src/drafts.ts";
import type { RequestRecord } from "../src/envelope.ts";
import type { AskModel } from "../src/model.ts";
import { savedReporters } from "../src/report-models.ts";
import { failingFor, savedModel, savedSteps } from "../src/models.ts";
import { DailyLimit } from "../src/rules.ts";
import { createApp } from "../src/server.ts";
import { Connections } from "../src/connections.ts";
import { Reports } from "../src/reports.ts";
import { openDatabase } from "../src/db/open.ts";
import { savedEmbed } from "../src/embed.ts";
import { libraryIn } from "../src/library.ts";
import { savedScore } from "../src/rerank.ts";
import { fillLibrary } from "../src/seed.ts";
import { startOthers } from "../src/others.ts";
import { ATLAS_SCOPES, doorFor } from "../src/tokens.ts";
import { trackerAt } from "../src/tracker.ts";
import type { NextStep } from "../src/assistant.ts";

const QUESTION = "What do our customers say about delivery?";
const good = { points: [{ claim: "Late parcels are common", document: "D1", quote: "41 of 180 messages" }], missing: [] };
const never = () => new Promise<never>(() => {});
const stops: (() => void)[] = [];
const { db, steps, close } = await openDatabase();
await fillLibrary(db);
after(() => { stops.forEach((stop) => stop()); return close(); });

async function start(askModel: AskModel, deadlineMs = 2000, window = 20_000, nextStep: NextStep = savedSteps(), tasksDeadlineMs = 2000, loseAnswers = 0, trackerUrl?: string, reporters = savedReporters()) {
  const records: RequestRecord[] = [];
  const { atlas, client, signIn, tracker: { tasks }, stop } = await startOthers({ loseAnswers }), connections = new Connections(db, client);
  stops.push(stop);
  await connections.providerFor(people[0]!).saveTokens({ access_token: await signIn.tokenFor({ app: "atlas", person: "mia", server: client.server.href, scope: "tasks:read tasks:create" }), token_type: "Bearer" });
  const tracker = trackerAt(new URL(trackerUrl ?? client.server), connections, 150);
  const app = createApp({ tracker, connections, door: doorFor(atlas, signIn.metadata, ATLAS_SCOPES), drafts: new Drafts(db), library: libraryIn(db, savedEmbed(), savedScore()), limit: new DailyLimit(), askModel, ...reporters, reports: new Reports(db, steps), nextStep, window, today: () => "2026-12-30" }, (record) => records.push(record), deadlineMs, tasksDeadlineMs);
  app.listen(0, "127.0.0.1");
  await once(app, "listening");
  stops.push(() => { app.closeAllConnections(); app.close(); });
  const url = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
  const draft = (request: unknown) => fetch(`${url}/tasks`, { method: "POST", headers: { authorization: "Bearer demo-mia" }, body: JSON.stringify({ request }), signal: AbortSignal.timeout(1500) });
  const ask = (init: RequestInit = {}) => fetch(`${url}/briefs`, { method: "POST", headers: { authorization: "Bearer demo-mia" }, body: JSON.stringify({ question: QUESTION }), signal: AbortSignal.timeout(1500), ...init });
  const confirm = (id: string, token = "demo-mia") => fetch(`${url}/drafts/${id}/confirm`, { method: "POST", headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(1500) });
  const report = (question: string) => fetch(`${url}/reports`, { method: "POST", headers: { authorization: "Bearer demo-mia" }, body: JSON.stringify({ question }), signal: AbortSignal.timeout(1500) });
  const look = (path: string, token = "demo-mia") => fetch(`${url}${path}`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(1500) });
  return { ask, draft, confirm, report, look, records, tasks };
}
async function until(ready: () => boolean) {
  for (let i = 0; i < 200 && !ready(); i++) await new Promise((next) => setTimeout(next, 5));
  assert(ready(), "waited for a second");
}

test("the answer and the record have the same ID", async () => {
  const { ask, records } = await start(async () => good);
  const response = await ask(), body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.status, "done");
  assert.equal(body.id, response.headers.get("x-request-id"));
  assert.equal(records.length, 1);
  assert.equal(records[0]!.id, body.id);
  assert.equal(records[0]!.outcome, "done");
  assert.equal(records[0]!.person, "mia");
});

test("a model that never answers can't hold the request past its deadline", async () => {
  const { ask, records } = await start(never, 100);
  const started = performance.now(), response = await ask();
  assert.equal(response.status, 504);
  assert(performance.now() - started < 1000);
  assert.deepEqual([records.length, records[0]!.stage, records[0]!.outcome], [1, "model", "too late"]);
  assert(records[0]!.total_ms >= 95);
});

test("the model call is told to stop at the deadline", async () => {
  let signal: AbortSignal | undefined;
  const { ask } = await start((_, __, given) => ((signal = given), never()), 50);
  await ask();
  assert.equal(signal?.aborted, true);
});

test("a brief that came too late doesn't count", async () => {
  let slow = true;
  const { ask } = await start(async () => (slow ? never() : good), 50);
  for (let i = 0; i < 4; i++) assert.equal((await ask()).status, 504);
  slow = false;
  assert.equal((await ask()).status, 200);

  // the same with a model that hands over what it has when it is told to stop
  const other = await start((_, __, signal) => new Promise((reply) => signal.addEventListener("abort", () => reply(good))), 50);
  for (let i = 0; i < 4; i++) assert.equal((await other.ask()).status, 504);
});

test("when the person leaves, the model call stops, and the brief counts", async () => {
  let signal: AbortSignal | undefined, slow = true;
  const { ask, records } = await start(async (_, __, given) => ((signal = given), slow ? never() : good));
  for (let i = 1; i <= 3; i++) {
    signal = undefined;
    const page = new AbortController(), answer = ask({ signal: page.signal }).catch(() => "left");
    await until(() => signal !== undefined);
    page.abort();
    assert.equal(await answer, "left");
    await until(() => records.length === i);
    assert.equal(signal!.aborted, true);
    assert.equal(records.at(-1)!.outcome, "cancelled");
  }
  slow = false;
  assert.equal((await ask()).status, 429);
});

test("who is asking comes from the session, not from the body", async () => {
  let seen: string[] = [];
  const { ask, records } = await start(async (_, given) => ((seen = given.map((one) => one.id)), good));
  assert.equal((await ask({ headers: {} })).status, 401);
  assert.equal((await ask({ headers: { authorization: "Bearer omar" } })).status, 401);
  assert.deepEqual(seen, []);
  await ask({ body: JSON.stringify({ question: QUESTION, person: "omar" }) });
  assert((seen as string[]).includes("D1") && !(seen as string[]).includes("D4"));
  assert.deepEqual(records.map((one) => one.person), [null, null, "mia"]);
});

test("a bad request is refused before the model, and still leaves a record", async () => {
  let calls = 0;
  const { ask, records } = await start(async () => (calls++, good));
  const bodies = ["", "{", "null", "[]", '{"question": 7}', '{"question": "  "}', JSON.stringify({ question: "x".repeat(501) }), "x".repeat(5_000_000)];
  for (const body of bodies) assert.equal((await ask({ body })).status, 400, body.slice(0, 20));
  assert.equal(calls, 0);
  assert.equal(records.length, bodies.length);
  assert(records.every((one) => one.stage === "input" && one.outcome === "bad request"));
});

test("a failure is explained in the record, not to the person", async () => {
  const { ask, records } = await start(async () => { throw new Error("connect ECONNREFUSED 10.0.0.7:11434"); });
  const response = await ask(), text = await response.text();
  assert.equal(response.status, 502);
  assert.doesNotMatch(text, /10\.0\.0\.7/);
  assert.match(records[0]!.outcome, /10\.0\.0\.7/);
});

test("a prompt that is too long is refused, and the answer names the documents", async () => {
  const { ask } = await start(async () => assert.fail("the model was called"), 2000, 900);
  const response = await ask(), body = await response.json();
  assert.equal(response.status, 413);
  assert.deepEqual([body.reason, body.notRead.length], ["too long", 5]);
});

test("a request for tasks gets drafts, and has its own deadline", async () => {
  const REQUEST = "Read our documents and draft every task that is worth doing.";
  const { draft, records } = await start(savedModel(), 1);
  const response = await draft(REQUEST), body = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual([body.status, body.complete, body.drafts.length], ["done", true, 3]);
  assert.equal(records[0]!.tools.length, 16);
  assert.equal(records[0]!.outcome, "done");
  assert.equal((await draft("")).status, 400);
});

test("a request for tasks can fail, be too late or be over the limit", async () => {
  const late = await start(savedModel(), 2000, 20_000, never, 50);
  assert.deepEqual([(await late.draft("a")).status, late.records[0]!.outcome], [504, "too late"]);
  const broken = await start(savedModel(), 2000, 20_000, async () => { throw new Error("secret"); }), answer = await broken.draft("a");
  assert.equal(answer.status, 502);
  assert.doesNotMatch(await answer.text(), /secret/);
  const quiet = await start(savedModel(), 2000, 20_000, async () => ({ text: "Nothing to do.", calls: [] }));
  const codes = [];
  for (let n = 0; n < 4; n++) codes.push((await quiet.draft("a")).status);
  assert.deepEqual(codes, [200, 200, 200, 429]);
});

test("a person confirms a draft, the answer gets lost, and there is one new task", async () => {
  const { draft, confirm, tasks, records } = await start(savedModel(), 2000, 20_000, savedSteps(), 2000, 3);
  const { drafts } = await (await draft("Read our documents and draft every task that is worth doing.")).json();
  assert.equal(tasks.length, 2, "drafting creates nothing");
  const id = drafts[0].id, first = await confirm(id);
  assert.equal(first.status, 200, "the second try found the task");
  assert.equal((await confirm(id)).status, 200);
  assert.equal(tasks.length, 3);
  assert.equal(tasks[2]!.title, drafts[0].title);
  assert.deepEqual(records.slice(1).map((one) => one.outcome), ["created", "created"]);
  assert.equal((await confirm(id, "demo-omar")).status, 404);
  assert.equal((await confirm(id, "nobody")).status, 401);
  assert.equal((await confirm("..%2F")).status, 404);
});

test("without a tracker there are still drafts, and a confirmation says that we don't know", async () => {
  const { draft, confirm, records } = await start(savedModel(), 2000, 20_000, savedSteps(), 2000, 0, "http://127.0.0.1:1/mcp");
  const { drafts } = await (await draft("Read our documents and draft every task that is worth doing.")).json();
  assert.equal(records[0]!.tools.filter((one) => one.result === "problem").length, 1);
  const response = await confirm(drafts[0].id);
  assert.deepEqual([response.status, (await response.json()).status], [503, "unknown"]);
});

test("when the database fails, neither the answer nor the record has the question", async () => {
  const { ask, records } = await start(async () => good);
  await db.execute(sql`ALTER TABLE documents RENAME TO away`);
  try {
    const response = await ask({ body: JSON.stringify({ question: "SECRET question" }) });
    assert.equal(response.status, 500);
    assert.doesNotMatch(await response.text(), /SECRET|select/i);
    assert.equal(records[0]!.outcome, "error: the query failed (42P01)");
    assert.doesNotMatch(JSON.stringify(records), /SECRET/);
  } finally { await db.execute(sql`ALTER TABLE away RENAME TO documents`); }
});

test("a zero character is a bad request, because PostgreSQL can't store it", async () => {
  const { ask, draft } = await start(async () => good);
  assert.equal((await ask({ body: JSON.stringify({ question: "\u0000 lamp" }) })).status, 400);
  assert.equal((await draft("\u0000 lamp")).status, 400);
});

test("a report goes through the workflow, and the record shows its rounds but none of its words", async () => {
  const { report, records } = await start(savedModel());
  const response = await report("What went wrong for our customers in November?"), body = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual([body.status, body.isBrief, body.objections], ["done", false, []]);
  assert.match(body.text, /41 of 180/);
  assert.deepEqual(records[0]!.rounds, ["critic: 1", "ok"]);
  assert.match(records[0]!.version!, /^\w{8}( \w{8}){3} \d+$/);
  assert.doesNotMatch(JSON.stringify(records), /41 of|complaint|lamp/);
});

test("a report has more time than a brief, and when it is up, the person gets what we have", async () => {
  const { report, records } = await start(savedModel(), 50, 20_000, savedSteps(), 300, 0, undefined, { plan: async (request) => [request], write: never, criticize: never });
  const body = await (await report("What went wrong for our customers in November?")).json();
  assert.deepEqual([body.status, body.isBrief], ["done", true]);
  assert(records[0]!.total_ms >= 290);
  assert.deepEqual(records[0]!.rounds, ["stopped: too late"]);
});

const REVIEW = "Write a review of November: late parcels, returned lamps, and what customers wish for.";
test("a review in three parts, with the replies of real models", async () => {
  const { report, records } = await start(savedModel()), body = await (await report(REVIEW)).json();
  assert.deepEqual([body.status, body.isBrief, body.parts.length], ["done", false, 3]);
  assert.match(body.text, /41 of 180.*22 lamps/);
  assert.deepEqual(records[0]!.parts.map((one) => one.outcome), ["found", "found", "found"]);
  assert(records[0]!.planned_tokens! > 3_000 && records[0]!.text_tokens! > 1_500, "the tokens of all three");
});

test("the same review without the part about returned lamps", async () => {
  const { report } = await start(failingFor(savedModel(), "returned")), body = await (await report(REVIEW)).json();
  assert.deepEqual([body.status, body.isBrief], ["done", false]);
  assert.match(body.text, /41 of 180/);
  assert.doesNotMatch(body.text, /say nothing about returned/);
  assert.match(body.text, /could not .*returned lamps/);
});

test("a finished report can be read again, but only by the person who asked for it", async () => {
  const { report, look, records } = await start(savedModel()), first = await (await report(REVIEW)).json();
  assert.equal(records[0]!.report, first.id);
  assert.deepEqual(await (await look(`/reports/${first.id}`)).json(), first);
  assert.equal((await look(`/reports/${first.id}`, "demo-omar")).status, 404);
  assert.equal((await look(`/reports/${first.id}`, "nobody")).status, 401);
  assert.equal((await look("/reports", "nobody")).status, 401);
  const { reports } = await (await look("/reports")).json();
  assert.deepEqual(reports[0], { id: first.id, request: REVIEW, status: "done" }, "the newest one comes first");
  assert.deepEqual((await (await look("/reports", "demo-omar")).json()).reports, []);
});

test("a report that isn't finished is shown as running", async () => {
  const { look } = await start(savedModel());
  await new Reports(db, steps).open("half", people[0]!, REVIEW);
  assert.deepEqual(await (await look("/reports/half")).json(), { id: "half", status: "running" });
});
