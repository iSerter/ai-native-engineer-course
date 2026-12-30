import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { after, test } from "node:test";
import { sql } from "drizzle-orm";
import { people } from "../src/data.ts";
import { Briefs } from "../src/briefs.ts";
import { Drafts } from "../src/drafts.ts";
import type { RequestRecord } from "../src/envelope.ts";
import type { AskModel } from "../src/model.ts";
import { savedReporters } from "../src/report-models.ts";
import { failingFor, savedModel, savedSteps } from "../src/models.ts";
import { noLimit, type Limit } from "../src/limit.ts";
import { threeADay } from "./three.ts";
import { createApp } from "../src/server.ts";
import { Connections } from "../src/connections.ts";
import { mailerAt } from "../src/mail.ts";
import { work } from "../src/worker.ts";
import { reports as reportsTable } from "../src/db/schema.ts";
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
import { buildPage } from "../src/page.ts";

const QUESTION = "What do our customers say about delivery?";
const good = { points: [{ claim: "Late parcels are common", document: "D1", quote: "41 of 180 messages" }], missing: [] };
const page = await buildPage();
const never = () => new Promise<never>(() => {});
const stops: (() => void)[] = [() => lastWorker.abort()];
let lastWorker = new AbortController();
const { db, steps, close } = await openDatabase();
await fillLibrary(db);
after(() => { stops.forEach((stop) => stop()); return close(); });

/** The next app gets this limit. */
let limit: Limit = noLimit;
async function start(askModel: AskModel, deadlineMs = 2000, window = 20_000, nextStep: NextStep = savedSteps(), tasksDeadlineMs = 2000, loseAnswers = 0, trackerUrl?: string, reporters = savedReporters()) {
  const records: RequestRecord[] = [];
  const { atlas, client, signIn, tracker: { tasks }, mail: { sent: mails }, mailUrl, stop: stopOthers } = await startOthers({ loseAnswers }), connections = new Connections(db, client);
  stops.push(stopOthers);
  await connections.providerFor(people[0]!).saveTokens({ access_token: await signIn.tokenFor({ app: "atlas", person: "mia", server: client.server.href, scope: "tasks:read tasks:create" }), token_type: "Bearer" });
  const tracker = trackerAt(new URL(trackerUrl ?? client.server), connections, 150);
  await db.delete(reportsTable); // the workers of the test before must find nothing
  const stop = new AbortController(), runs: RequestRecord[] = [], deps = { page, tracker, connections, door: doorFor(atlas, signIn.metadata, ATLAS_SCOPES), briefs: new Briefs(db), drafts: new Drafts(db), library: libraryIn(db, savedEmbed(), savedScore()), limit, askModel, ...reporters, reports: new Reports(db, steps), sendMail: mailerAt(mailUrl), nextStep, window, today: () => "2026-12-30" };
  const app = createApp(deps, (record) => records.push(record), deadlineMs, tasksDeadlineMs);
  limit = noLimit;
  lastWorker.abort();
  lastWorker = stop;
  void work(deps, (record) => runs.push(record), stop.signal, { deadlineMs: tasksDeadlineMs, pollMs: 10 });
  app.listen(0, "127.0.0.1");
  await once(app, "listening");
  stops.push(() => { app.closeAllConnections(); app.close(); });
  const url = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
  const draft = (request: unknown) => fetch(`${url}/tasks`, { method: "POST", headers: { authorization: "Bearer demo-mia" }, body: JSON.stringify({ request }), signal: AbortSignal.timeout(1500) });
  const ask = (init: RequestInit = {}) => fetch(`${url}/briefs`, { method: "POST", headers: { authorization: "Bearer demo-mia" }, body: JSON.stringify({ question: QUESTION }), signal: AbortSignal.timeout(1500), ...init });
  const confirm = (id: string, token = "demo-mia") => fetch(`${url}/drafts/${id}/confirm`, { method: "POST", headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(1500) });
  const post = (path: string, body: object, token = "demo-mia") => fetch(`${url}${path}`, { method: "POST", headers: { authorization: `Bearer ${token}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(1500) });
  /** Orders a report, and looks again and again until no worker has it any more. */
  const report = async (question: string, to?: string) => {
    const { id } = await (await post("/reports", { question, to })).json();
    return settled(id);
  };
  const settled = async (id: string) => {
    for (let i = 0; i < 300; i++) {
      const body = await (await look(`/reports/${id}`)).json();
      if (body.status !== "queued" && body.status !== "running") return body;
      await new Promise((next) => setTimeout(next, 10));
    }
    assert.fail("the report didn't come to an end");
  };
  const look = (path: string, token = "demo-mia") => fetch(`${url}${path}`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(1500) });
  return { url, ask, draft, confirm, post, report, settled, look, records, runs, tasks, mails };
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
  limit = threeADay();
  let slow = true;
  const { ask } = await start(async () => (slow ? never() : good), 50);
  for (let i = 0; i < 4; i++) assert.equal((await ask()).status, 504);
  slow = false;
  assert.equal((await ask()).status, 200);

  // the same with a model that hands over what it has when it is told to stop
  limit = threeADay();
  const other = await start((_, __, signal) => new Promise((reply) => signal.addEventListener("abort", () => reply(good))), 50);
  for (let i = 0; i < 4; i++) assert.equal((await other.ask()).status, 504);
});

test("when the person leaves, the model call stops, and the brief counts", async () => {
  limit = threeADay();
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

test("TODO 1: a failure is explained in the record, not to the person, and without the words of the error", async () => {
  const { ask, records } = await start(async () => { throw Object.assign(new Error("connect ECONNREFUSED 10.0.0.7:11434"), { code: "ECONNREFUSED" }); });
  const response = await ask(), text = await response.text();
  assert.equal(response.status, 502);
  assert.doesNotMatch(text, /10\.0\.0\.7/);
  assert.match(records[0]!.outcome, /^Error ECONNREFUSED/);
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
  limit = threeADay();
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
  const { report, runs } = await start(savedModel()), body = await report("What went wrong for our customers in November?");
  assert.deepEqual([body.status, body.isBrief, body.objections], ["done", false, []]);
  assert.match(body.text, /41 of 180/);
  assert.deepEqual([runs[0]!.outcome, runs[0]!.person, runs[0]!.report, runs[0]!.rounds], ["done", "mia", body.id, ["critic: 1", "ok"]]);
  assert.match(runs[0]!.version!, /^\w{8}( \w{8}){3} \d+$/);
  assert.doesNotMatch(JSON.stringify(runs), /41 of|complaint|lamp/);
});

test("a report has a deadline too, and when it is up, the person gets what we have", async () => {
  const { report, runs } = await start(savedModel(), 50, 20_000, savedSteps(), 300, 0, undefined, { plan: async (request) => [request], write: never, criticize: never });
  const body = await report("What went wrong for our customers in November?");
  assert.deepEqual([body.status, body.isBrief], ["done", true]);
  assert(runs[0]!.total_ms >= 290);
  assert.deepEqual(runs[0]!.rounds, ["stopped: too late"]);
});

const REVIEW = "Write a review of November: late parcels, returned lamps, and what customers wish for.";
test("a review in three parts, with the replies of real models", async () => {
  const { report, runs } = await start(savedModel()), body = await report(REVIEW);
  assert.deepEqual([body.status, body.isBrief, body.parts.length], ["done", false, 3]);
  assert.match(body.text, /41 of 180.*22 lamps/);
  assert.deepEqual(runs[0]!.parts.map((one) => one.outcome), ["found", "found", "found"]);
  assert(runs[0]!.planned_tokens! > 3_000 && runs[0]!.text_tokens! > 1_500, "the tokens of all three");
});

test("the same review without the part about returned lamps", async () => {
  const { report } = await start(failingFor(savedModel(), "returned")), body = await report(REVIEW);
  assert.deepEqual([body.status, body.isBrief], ["done", false]);
  assert.match(body.text, /41 of 180/);
  assert.doesNotMatch(body.text, /say nothing about returned/);
  assert.match(body.text, /could not .*returned lamps/);
});

test("a finished report can be read again, but only by the person who asked for it", async () => {
  const { report, look, runs } = await start(savedModel()), first = await report(REVIEW);
  assert.equal(runs[0]!.report, first.id);
  assert.deepEqual(await (await look(`/reports/${first.id}`)).json(), first);
  assert.equal((await look(`/reports/${first.id}`, "demo-omar")).status, 404);
  assert.equal((await look(`/reports/${first.id}`, "nobody")).status, 401);
  assert.equal((await look("/reports", "nobody")).status, 401);
  const { reports } = await (await look("/reports")).json();
  assert.deepEqual(reports[0], { id: first.id, request: REVIEW, status: "done" }, "the newest one comes first");
  assert.deepEqual((await (await look("/reports", "demo-omar")).json()).reports, []);
});

test("the person gets a number at once, and can close the page", async () => {
  const { post, settled } = await start(async (...given) => { await new Promise((next) => setTimeout(next, 200)); return savedModel()(...given); });
  const started = performance.now(), response = await post("/reports", { question: REVIEW }), { id, status } = await response.json();
  assert(performance.now() - started < 150);
  assert.deepEqual([response.status, status, response.headers.get("location")], [202, "queued", `/reports/${id}`]);
  assert.equal((await settled(id)).status, "done");
});

test("TODO 1: a trainee can order a report, but not for somebody else, and can't create a task", async () => {
  const { post, confirm } = await start(savedModel()), codes = [];
  for (const [body, token] of [[{ question: REVIEW }, "demo-ben"], [{ question: REVIEW, to: "omar" }, "demo-ben"], [{ question: REVIEW, to: "omar" }, "demo-mia"]] as const) codes.push((await post("/reports", body, token)).status);
  assert.deepEqual(codes, [202, 403, 202]);
  await new Drafts(db).save(people[2]!, [{ id: "ben-draft", title: "Order 5,000 lamps", document: "D3", quote: "22 lamps came back" }]);
  const response = await confirm("ben-draft", "demo-ben");
  assert.deepEqual([response.status, (await response.json()).status], [403, "not allowed"]);
});

test("the fourth report of a day is refused at once", async () => {
  limit = threeADay();
  const { post } = await start(savedModel());
  for (let i = 0; i < 3; i++) assert.equal((await post("/reports", { question: REVIEW })).status, 202);
  const last = await post("/reports", { question: REVIEW });
  assert.deepEqual([last.status, (await last.json()).reason], [429, "daily limit"]);
});

test("only a colleague can get a report", async () => {
  const { post } = await start(savedModel());
  for (const to of ["mia", "somebody@else.example", "", null, ["omar"]]) assert.equal((await post("/reports", { question: REVIEW, to })).status, 400, String(to));
});

test("a report for Omar waits until Mia has read it", async () => {
  const { report, look, mails, runs } = await start(savedModel()), body = await report(REVIEW, "omar");
  assert.equal(body.status, "waiting");
  assert.equal(body.asks.to, "omar");
  assert.match(body.asks.report.text, /41 of 180.*22 lamps/);
  assert.deepEqual([mails, runs.map((one) => one.outcome)], [[], ["waiting"]]);
  assert.equal((await (await look("/reports")).json()).reports[0].status, "waiting");
});

test("Mia says yes, and Omar gets exactly the text that Mia has read", async () => {
  const { report, post, settled, look, mails, runs, records } = await start(savedModel()), { id, asks } = await report(REVIEW, "omar");
  assert.equal((await post(`/reports/${id}/answer`, { question: asks.id, answer: "yes" })).status, 400);
  assert.equal((await post(`/reports/${id}/answer`, { answer: "send" })).status, 400, "an answer to what?");
  assert.equal((await post(`/reports/${id}/answer`, { question: asks.id, answer: "expired" })).status, 400, "only our code says this");
  assert.equal((await post(`/reports/${id}/answer`, { question: asks.id, answer: "send" }, "demo-omar")).status, 404);
  assert.equal((await post(`/reports/${id}/answer`, { question: asks.id, answer: "send" }, "nobody")).status, 401);
  assert.equal((await post(`/reports/${id}/answer`, { question: asks.id, answer: "send" })).status, 202);
  const body = await settled(id);
  assert.deepEqual([body.status, body.mail, body.asks], ["done", { to: "omar", status: "sent" }, undefined]);
  assert.equal((await (await look("/reports")).json()).reports[0].mail, "sent");
  assert.deepEqual(mails, [{ from: "mia@shop.example", to: "omar@shop.example", subject: REVIEW, text: asks.report.text }]);
  assert.equal((await post(`/reports/${id}/answer`, { question: asks.id, answer: "refuse" })).status, 409);
  assert.deepEqual(runs.map((one) => one.outcome), ["waiting", "done"]);
  assert.deepEqual(records.filter((one) => one.outcome === "queued" || one.outcome === "answer: send").map((one) => one.report), [id, id]);
});

test("TODO 3: Mia changes the text on the card, and only a yes to the new one sends it", async () => {
  const { report, post, settled, look, mails } = await start(savedModel()), { id, asks } = await report(REVIEW, "omar"), card = async () => (await (await look("/cards")).json()).cards.find((one: { id: string }) => one.id === id);
  assert.deepEqual([(await card()).state, (await card()).question, (await card()).text], ["open", asks.id, asks.report.text]);
  const change = (body: object, token?: string) => post(`/reports/${id}/text`, body, token);
  for (const body of [{ text: "New" }, { question: asks.id }, { question: asks.id, text: " " }, { question: asks.id, text: "x".repeat(2001) }]) assert.equal((await change(body)).status, 400);
  assert.deepEqual([(await change({ question: asks.id, text: "New" }, "demo-omar")).status, (await change({ question: asks.id, text: "New" }, "nobody")).status], [404, 401]);
  assert.equal((await change({ question: asks.id, text: " 41 of 180 [D1]. " })).status, 200);
  assert.deepEqual([(await card()).text, (await card()).was], ["41 of 180 [D1].", asks.report.text]);
  const late = await post(`/reports/${id}/answer`, { question: asks.id, answer: "send" });
  assert.deepEqual([late.status, (await late.json()).error], [409, "This was answered or changed in the meantime. Please read the card again."]);
  assert.equal((await change({ question: asks.id, text: "Older" })).status, 409);
  await post(`/reports/${id}/answer`, { question: (await card()).question, answer: "send" });
  await settled(id);
  assert.deepEqual([mails.map((one) => one.text), (await card()).state], [["41 of 180 [D1]."], "sent"]);
});
test("cards: a suggested task can be created or refused", async () => {
  const { url, draft, confirm, look, post, tasks } = await start(savedModel()), { drafts } = await (await draft("Read our documents and draft every task that is worth doing.")).json(), before = tasks.length;
  const cards = async (token?: string) => (await (await look("/cards", token)).json()).cards.filter((one: { id: string }) => drafts.some((draft: { id: string }) => draft.id === one.id));
  assert.deepEqual((await cards()).map((one: { kind: string; state: string }) => `${one.kind} ${one.state}`), ["task open", "task open", "task open"]);
  assert.deepEqual([await cards("demo-omar"), (await fetch(`${url}/cards`)).status], [[], 401]);
  assert.equal((await post(`/drafts/${drafts[0].id}/refuse`, {}, "demo-omar")).status, 409);
  assert.equal((await post(`/drafts/${drafts[0].id}/refuse`, {})).status, 200);
  assert.equal((await confirm(drafts[0].id)).status, 404);
  assert.equal((await confirm(drafts[1].id)).status, 200);
  assert.equal((await post(`/drafts/${drafts[1].id}/refuse`, {})).status, 409);
  assert.deepEqual((await cards()).map((one: { state: string }) => one.state).sort(), ["created", "open"]);
  assert.equal(tasks.length, before + 1);
});

const LIVE = { authorization: "Bearer demo-mia", accept: "text/event-stream" };
async function statesOf(response: Response) {
  return (await response.text()).split("\n\n").filter(Boolean).map((event) => JSON.parse(event.replace(/^data: /, "")));
}
/** A model that writes its reply in two pieces, and waits between them until the test lets it go on. */
function twoPieces() {
  let goOn!: () => void;
  const wait = new Promise<void>((go) => { goOn = go; }), text = JSON.stringify(good);
  const askModel: AskModel = async (_question, _documents, _signal, _report, onText) => { onText?.(text.slice(0, -14), 1); await wait; onText?.(text, 1); return good; };
  return { goOn, askModel };
}
test("stream: the page sees the steps before the reply is finished, and the last state is the result", async () => {
  const { goOn, askModel } = twoPieces(), { ask, records } = await start(askModel);
  const response = await ask({ headers: LIVE });
  assert.deepEqual([response.status, response.headers.get("content-type"), response.headers.get("x-accel-buffering")], [200, "text/event-stream", "no"]);
  assert.match(response.headers.get("cache-control")!, /no-store, no-transform/);
  assert.equal(records.length, 0, "the work isn't finished, but the page has an answer");
  goOn();
  const states = await statesOf(response), last = states.at(-1);
  assert.deepEqual(states.slice(0, 2).map((one) => one.step), ["search", "write"]);
  assert.deepEqual([last.status, last.text, last.sources, last.dropped], ["done", "Late parcels are common [D1].", ["D1"], undefined]);
  assert.equal(new Set(states.map((one) => one.id)).size, 1);
  assert.deepEqual(records.map((one) => [one.id, one.outcome]), [[last.id, "done"]]);
});
test("stream: other programs get one JSON answer, as before", async () => {
  const { ask } = await start(async () => good), response = await ask();
  assert.equal(response.headers.get("content-type"), "application/json");
  assert.equal((await response.json()).status, "done");
});
test("stream: every bad ending is the last state, because the code 200 is out already", async () => {
  const late = await start(never, 100);
  assert.deepEqual((({ id, ...rest }) => rest)((await statesOf(await late.ask({ headers: LIVE }))).at(-1)), { status: "stopped", reason: "too late" });
  const broken = await start(async () => { throw new Error("secret words"); }), states = await statesOf(await broken.ask({ headers: LIVE }));
  assert.equal(states.at(-1).status, "failed");
  assert.doesNotMatch(JSON.stringify(states), /secret/);
  limit = threeADay();
  const limited = await start(async () => good);
  for (let n = 0; n < 3; n++) await limited.ask();
  assert.equal((await statesOf(await limited.ask({ headers: LIVE }))).at(-1).reason, "daily limit");
});
test("stream: what we know before we start is still a normal answer", async () => {
  const { ask } = await start(async () => good);
  assert.equal((await ask({ headers: { accept: "text/event-stream" } })).status, 401);
  assert.equal((await ask({ headers: LIVE, body: "{}" })).status, 400);
});
test("stream: when the page is closed, the model is stopped", async () => {
  let stopped = false;
  const { ask, records } = await start((_question, _documents, signal) => new Promise((_, no) => signal.addEventListener("abort", () => { stopped = true; no(new Error()); })));
  const leave = new AbortController(), response = await ask({ headers: LIVE, signal: leave.signal });
  await response.body!.getReader().read();
  leave.abort();
  for (let n = 0; n < 50 && !records.length; n++) await new Promise((go) => setTimeout(go, 10));
  assert.deepEqual([stopped, records.map((one) => one.outcome)], [true, ["cancelled"]]);
});
test("TODO 3: the page can open a brief again, change a sentence and take that back", async () => {
  const { ask, look, post } = await start(async () => good), first = await (await ask()).json();
  assert.deepEqual([first.version, first.canUndo, first.points], [1, false, [{ ...good.points[0], n: 0, unknown: [], was: null }]]);
  assert.deepEqual(await (await look(`/briefs/${first.id}`)).json(), first);
  const change = await post(`/briefs/${first.id}`, { version: 1, n: 0, claim: "50 parcels were late" }), { status, brief } = await change.json();
  assert.deepEqual([change.status, status, brief.text, brief.points[0].unknown], [200, "saved", "50 parcels were late [D1].", ["50"]]);
  const late = await post(`/briefs/${first.id}`, { version: 1, n: 0, claim: "No" });
  assert.deepEqual([late.status, (await late.json()).brief.version], [409, 2]);
  assert.equal((await (await post(`/briefs/${first.id}`, { version: 2, undo: true })).json()).brief.text, first.text);
  assert.equal((await post(`/briefs/${first.id}`, { version: 3 })).status, 400);
});
test("brief: other people can't open or change it", async () => {
  const { url, ask, look, post } = await start(async () => good), { id } = await (await ask()).json();
  assert.deepEqual([(await look(`/briefs/${id}`, "demo-omar")).status, (await post(`/briefs/${id}`, { version: 1, n: 0, claim: "No" }, "demo-omar")).status, (await fetch(`${url}/briefs/${id}`)).status, (await fetch(`${url}/briefs/${id}`, { method: "POST" })).status], [404, 404, 401, 401]);
});
test("document: it opens only for people who may read it now", async () => {
  const { url, look } = await start(async () => good), found = await (await look("/documents/D1")).json();
  assert.deepEqual([found.id, /41 of 180/.test(found.text)], ["D1", true]);
  assert.deepEqual([(await look("/documents/D4")).status, (await look("/documents/D4", "demo-omar")).status, (await look("/documents/D999")).status, (await fetch(`${url}/documents/D1`)).status, (await fetch(`${url}/documents/D1`, { method: "POST" })).status], [404, 200, 404, 401, 404]);
});
test("brief: if it can't be saved, it doesn't count", async () => {
  limit = threeADay();
  const { ask } = await start(async () => good), save = Briefs.prototype.save;
  Briefs.prototype.save = async () => { throw new Error("database is locked"); };
  try {
    for (let n = 0; n < 4; n++) assert.equal((await ask()).status, 500);
  } finally {
    Briefs.prototype.save = save;
  }
  assert.equal((await ask()).status, 200);
});
test("page: it is served with its files, and may only load our own", async () => {
  const { url } = await start(async () => good), files = await Promise.all(["/", "/main.js", "/page.css"].map((path) => fetch(url + path)));
  assert.deepEqual(files.map((one) => [one.status, one.headers.get("content-type")!.split(";")[0], one.headers.get("content-security-policy")]), ["text/html", "text/javascript", "text/css"].map((type) => [200, type, "default-src 'self'; frame-ancestors 'none'"]));
  assert.match(await files[0]!.text(), /<div id="root">/);
  assert.match(await files[1]!.text(), /Atlas Workspace/);
  assert.equal((await fetch(`${url}/`, { method: "POST" })).status, 404);
});
test("page: the cookie works for our own page, and not for a request that another page sends", async () => {
  const { url, ask } = await start(async () => good), login = await fetch(`${url}/login/mia`, { redirect: "manual" });
  assert.deepEqual([login.status, login.headers.get("location")], [302, "/"]);
  const cookie = login.headers.get("set-cookie")!;
  assert.match(cookie, /HttpOnly; SameSite=Lax; Path=\/$/);
  const from = async (site?: string) => (await ask({ headers: { cookie: cookie.split(";")[0]!, ...(site && { "sec-fetch-site": site }) } })).status;
  assert.deepEqual([await from("same-origin"), await from("same-site"), await from("cross-site"), await from()], [200, 401, 401, 401]);
});
