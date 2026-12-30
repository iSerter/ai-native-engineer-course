import assert from "node:assert/strict";
import { once } from "node:events";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, test } from "node:test";
import { Known } from "../src/errors.ts";
import { sql } from "drizzle-orm";
import { Client, InsufficientScopeError, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { documents } from "../src/data.ts";
import { Briefs } from "../src/briefs.ts";
import { Drafts } from "../src/drafts.ts";
import type { RequestRecord } from "../src/envelope.ts";
import { savedReporters } from "../src/report-models.ts";
import { savedModel, savedSteps } from "../src/models.ts";
import { threeADay } from "./three.ts";
import { createApp } from "../src/server.ts";
import { Connections } from "../src/connections.ts";
import { Reports } from "../src/reports.ts";
import { openDatabase } from "../src/db/open.ts";
import { connections as connectionsTable, drafts as draftsTable } from "../src/db/schema.ts";
import { savedEmbed } from "../src/embed.ts";
import { libraryIn } from "../src/library.ts";
import { savedScore } from "../src/rerank.ts";
import { fillLibrary } from "../src/seed.ts";
import { startOthers } from "../src/others.ts";
import { workspace } from "../src/tools/workspace.ts";
import { ATLAS_SCOPES, doorFor } from "../src/tokens.ts";
import { NoAnswer, type Tracker } from "../src/tracker.ts";

const { db, steps, close } = await openDatabase(), stops: (() => void)[] = [];
await fillLibrary(db);
after(() => { stops.forEach((stop) => stop()); return close(); });

const others = await startOthers(), everything = ATLAS_SCOPES.join(" ");
stops.push(others.stop);
const tokenOf = (person: string, scope = everything) => others.signIn.tokenFor({ app: "digest", person, server: others.atlas.href, scope });

/** Starts a copy of Atlas. All copies share one database, and it has no drafts yet. */
async function copy(tracker: Partial<Tracker> = {}, deadlineMs = 2000) {
  const records: RequestRecord[] = [];
  await db.delete(draftsTable);
  await db.delete(connectionsTable);
  const app = createApp({ library: libraryIn(db, savedEmbed(), savedScore()), limit: threeADay(), askModel: savedModel(), ...savedReporters(), reports: new Reports(db, steps), sendMail: async () => {}, nextStep: savedSteps(), window: 20_000, today: () => "2026-12-30", briefs: new Briefs(db), drafts: new Drafts(db), door: doorFor(others.atlas, others.signIn.metadata, ATLAS_SCOPES), connections: new Connections(db, others.client), tracker: { list: async () => ["Order more packing paper"], create: async () => "AT-3", offers: async () => [], use: async () => "", ...tracker } }, (record) => records.push(record), deadlineMs);
  await once(app.listen(0, "127.0.0.1"), "listening");
  stops.push(() => { app.closeAllConnections(); app.close(); });
  return { url: `http://127.0.0.1:${(app.address() as AddressInfo).port}`, records };
}
/** The official client, with a token of one person. */
async function connect(url: string, who: string, old = false, scope = everything) {
  const token = await tokenOf(who, scope);
  const client = new Client({ name: "test", version: "1.0.0" }, old ? {} : { versionNegotiation: { mode: "auto" } });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${url}/mcp`), { authProvider: { token: async () => token } }));
  stops.push(() => void client.close());
  return client;
}
async function call(client: Client, name: string, args: Record<string, unknown>) {
  const { content, isError } = await client.callTool({ name, arguments: args });
  return { text: (content[0] as { text: string }).text, error: isError === true };
}
const draft = { title: "Find out why lamps arrive late", document: "D1", quote: "41 of 180 messages" };

test("an assistant finds our tools, with their rules", async () => {
  const { url } = await copy(), { tools } = await (await connect(url, "mia")).listTools();
  assert.deepEqual(tools.map((one) => one.name), ["search_documents", "read_document", "list_tasks", "draft_task"]);
  assert.match(JSON.stringify(tools[3]!.inputSchema), /at most 12 words/);
});

for (const old of [false, true]) test(`everybody gets their own documents, also after somebody else (${old ? "older" : "new"} protocol)`, async () => {
  const { url } = await copy(), omar = await connect(url, "omar", old), mia = await connect(url, "mia", old);
  assert.match((await call(omar, "read_document", { id: "D4" })).text, /carrier/);
  const { text, error } = await call(mia, "read_document", { id: "D4" });
  assert.equal(error, true);
  assert.doesNotMatch(text, /carrier/);
  const both = await Promise.all(Array.from({ length: 10 }, (_, n) => call(n % 2 ? omar : mia, "search_documents", { query: "november" })));
  both.forEach(({ text }, n) => assert.equal(text.includes("D4"), n % 2 === 1, `call ${n}`));
});

test("the calls go through the registry, and each request has its own record", async () => {
  const { url, records } = await copy(), mia = await connect(url, "mia"), before = records.length;
  const long = await call(mia, "draft_task", { ...draft, title: "word ".repeat(13) });
  assert.equal(long.error, true);
  assert.match(long.text, /title: at most 12 words/);
  await call(mia, "search_documents", { query: "lamps" });
  const [bad, good] = records.slice(before);
  assert.deepEqual([bad!.person, bad!.tools.map((one) => one.result)], ["mia", ["bad arguments"]]);
  assert.deepEqual(good!.tools.map((one) => `${one.tool} ${one.result}`), ["search_documents ok"]);
});

test("an assistant can read this person's documents, and no others", async () => {
  const { url } = await copy(), mia = await connect(url, "mia"), omar = await connect(url, "omar");
  assert.deepEqual((await mia.listResourceTemplates()).resourceTemplates.map((one) => one.uriTemplate), ["atlas://documents/{id}"]);
  const { contents } = await mia.readResource({ uri: "atlas://documents/D1" });
  assert.deepEqual(contents.map((one) => [one.uri, "text" in one && one.text]), [["atlas://documents/D1", documents[0]!.text]]);
  assert.equal((await omar.readResource({ uri: "atlas://documents/D4" })).contents.length, 1);
  const problem = async (id: string) => mia.readResource({ uri: `atlas://documents/${id}` }).then(() => assert.fail("it was there"), (error) => String(error).replaceAll(id, "?"));
  assert.equal(await problem("D4"), await problem("D99"), "it doesn't say that D4 exists");
});

test("an assistant drafts at one copy, and the person says yes at the other", async () => {
  const created: string[] = [], tracker = { create: async (_person: unknown, _task: unknown, key: string) => { created.push(key); return "AT-3"; } };
  const a = await copy(tracker), b = await copy(tracker);
  assert.match((await call(await connect(a.url, "mia"), "draft_task", draft)).text, /until the person says yes/);
  assert.deepEqual(created, [], "drafting creates nothing");
  const as = (who: string) => ({ headers: { authorization: `Bearer demo-${who}` } });
  const { drafts } = await (await fetch(`${b.url}/drafts`, as("mia"))).json();
  assert.deepEqual(drafts.map((one: any) => one.title), [draft.title]);
  assert.deepEqual((await (await fetch(`${a.url}/drafts`, as("omar"))).json()).drafts, []);
  for (const { url } of [b, a]) {
    const response = await fetch(`${url}/drafts/${drafts[0].id}/confirm`, { method: "POST", ...as("mia") });
    assert.deepEqual([response.status, (await response.json()).task], [200, "AT-3"]);
  }
  assert.equal(created.length, 1);
});

test("if a draft can't be saved, the assistant hears that it failed, and the record has the reason", async () => {
  const { url, records } = await copy(), mia = await connect(url, "mia"), save = Drafts.prototype.save;
  Drafts.prototype.save = async () => { throw new Known("database is locked"); };
  try {
    const { text, error } = await call(mia, "draft_task", draft);
    assert.deepEqual([error, /database|Drafted/.test(text)], [true, false]);
  } finally { Drafts.prototype.save = save; }
  assert.deepEqual([records.at(-1)!.tools[0]!.result, records.at(-1)!.tools[0]!.error], ["crashed", "database is locked"]);
});

test("the record says what the assistant did, and every request has a deadline", async () => {
  const { url, records } = await copy({ list: () => new Promise(() => {}) }, 300), mia = await connect(url, "mia"), started = performance.now();
  await mia.readResource({ uri: "atlas://documents/D1" }).catch(() => {});
  assert.deepEqual([records.at(-1)!.person, records.at(-1)!.outcome], ["mia", "resources/read 200"]);
  await assert.rejects(call(mia, "list_tasks", {}));
  assert(performance.now() - started < 1500);
  assert.equal(records.at(-1)!.outcome, "too late");
  const stream = await fetch(`${url}/mcp`, { method: "POST", headers: { authorization: `Bearer ${await tokenOf("mia")}`, "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2026-07-28", "mcp-method": "subscriptions/listen" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "subscriptions/listen", params: { notifications: { toolsListChanged: true }, _meta: { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientInfo": { name: "test", version: "1" }, "io.modelcontextprotocol/clientCapabilities": {} } } }) });
  assert.equal(stream.status, 200);
  assert.equal(records.at(-1)!.outcome, "subscriptions/listen 200", "it is still open, and already in the record");
  const reader = stream.body!.getReader();
  await reader.read();
  const more = await Promise.race([reader.read().then(({ done }) => (done ? "closed" : "open")), new Promise((next) => setTimeout(next, 500, "open"))]);
  assert.equal(more, "open", "the deadline doesn't close it");
  await reader.cancel();
});

test("a silent tracker is a problem that the assistant can read", async () => {
  const { url } = await copy({ list: async () => { throw new NoAnswer(); } });
  assert.deepEqual(await call(await connect(url, "mia"), "list_tasks", {}).then((one) => [one.error, /Do not call list_tasks again/.test(one.text)]), [true, true]);
});

test("nobody gets in without signing in, from another web page, or with a huge message", async () => {
  const { url, records } = await copy(), send = (headers: Record<string, string>, body = "{}") => fetch(`${url}/mcp`, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...headers }, body, signal: AbortSignal.timeout(1500) });
  const mia = await tokenOf("mia");
  assert.equal((await send({})).status, 401);
  assert.equal((await send({ authorization: "Bearer demo-mia" })).status, 401, "a session of our page is not a token");
  assert.equal((await send({ authorization: "Bearer guess" })).status, 401);
  assert.equal((await send({ authorization: `Bearer ${mia}`, origin: "https://evil.example" })).status, 403);
  assert.equal((await send({ authorization: `Bearer ${mia}` }, JSON.stringify({ text: "x".repeat(20_000) }))).status, 400);
  const host = await new Promise((done) => http.get(`${url}/mcp`, { headers: { host: "evil.example", authorization: `Bearer ${mia}` } }, (response) => { response.resume(); done(response.statusCode); }));
  assert.equal(host, 403);
  const others = await Promise.all(["/drafts", "/drafts/a/confirm"].map((path) => fetch(url + path, { method: path === "/drafts" ? "GET" : "POST", headers: { authorization: "Bearer demo-mia", origin: "https://evil.example" } })));
  assert.deepEqual(others.map((one) => one.status), [403, 403], "the button of a person is closed too");
  assert.equal(records.length, 8, "each one is in the record");
});

for (const old of [false, true]) test(`a token opens only the tools of its scope (${old ? "older" : "new"} protocol)`, async () => {
  const { url, records } = await copy(), reader = await connect(url, "mia", old, "documents:read"), drafter = await connect(url, "mia", old, "tasks:draft");
  const refused = (work: Promise<unknown>, scope: string) => assert.rejects(work, (error) => error instanceof InsufficientScopeError && String(error).includes(scope), scope);
  assert.match((await call(reader, "read_document", { id: "D1" })).text, /41 of 180/);
  assert.equal((await reader.readResource({ uri: "atlas://documents/D1" })).contents.length, 1);
  await refused(call(reader, "draft_task", draft), "tasks:draft");
  await refused(call(reader, "list_tasks", {}), "tasks:draft");
  assert.equal((await call(drafter, "draft_task", draft)).error, false);
  await refused(call(drafter, "read_document", { id: "D1" }), "documents:read");
  await refused(call(drafter, "search_documents", { query: "lamps" }), "documents:read");
  await refused(drafter.readResource({ uri: "atlas://documents/D1" }), "documents:read");
  assert.equal(records.flatMap((one) => one.tools).length, 3, "a refused tool never ran");
});

test("a tool that nobody gave a scope stays closed", async () => {
  const { url, records } = await copy(), inside = workspace as unknown as { tools: Map<string, unknown>; may: unknown }, { tools, may } = inside;
  inside.may = () => true; // the person may do it, and only the scope is missing
  tools.set("new_tool", { ...(tools.get("list_tasks") as object), name: "new_tool" });
  try {
    await assert.rejects(call(await connect(url, "mia"), "new_tool", {}), InsufficientScopeError);
    assert.equal(records.flatMap((one) => one.tools).length, 0);
  } finally { tools.delete("new_tool"); inside.may = may; }
});

test("every app may ask where to sign in", async () => {
  const { url } = await copy(), about = (method: string) => fetch(`${url}/.well-known/oauth-protected-resource/mcp`, { method });
  assert.deepEqual(await (await about("GET")).json(), { resource: others.atlas.href, authorization_servers: [others.client.issuer], scopes_supported: ATLAS_SCOPES });
  for (const method of ["HEAD", "OPTIONS", "POST"]) assert((await about(method)).status < 500, method);
});

test("a person without an account here gets nothing", async () => {
  const { url } = await copy(), response = await fetch(`${url}/mcp`, { method: "POST", headers: { authorization: `Bearer ${await tokenOf("eve")}` }, body: "{}" });
  assert.equal(response.status, 403);
});

test("in the browser, a person connects the tracker, and only in their own session", async () => {
  const { url } = await copy(), open = (path: string, cookie = "", headers = {}) => fetch(new URL(path, url), { redirect: "manual", headers: { cookie, ...headers } });
  const session = (await open("/login/mia")).headers.get("set-cookie")!;
  assert.match(session, /HttpOnly/);
  assert.equal((await open("/tracker/connect")).status, 401);
  assert.equal((await open("/tracker/connect", "", { authorization: "Bearer demo-mia" })).status, 401, "a browser has a cookie");
  const cookie = `theme=dark; ${session.split(";")[0]}`, start = await open("/tracker/connect", cookie);
  assert.equal(start.status, 302);
  const page = new URL(start.headers.get("location")!), text = await (await fetch(page)).text();
  assert.match(text, /Atlas Workspace wants to use/);
  assert.doesNotMatch(text, /delete/);
  page.searchParams.set("as", "mia");
  const back = new URL((await fetch(page, { redirect: "manual" })).headers.get("location")!), path = back.pathname + back.search;
  assert.equal((await open(path, "session=demo-omar")).status, 400);
  assert.deepEqual([(await open(path, cookie)).status, (await open(path, cookie)).status], [200, 400], "it works once");
  assert.equal((await open("/tracker/connect", cookie)).status, 200, "already connected");
});

test("when the database fails, nobody outside sees why, and the record has only a code", async () => {
  const { url, records } = await copy(), mia = await connect(url, "mia");
  await db.execute(sql`ALTER TABLE documents RENAME TO away`);
  try {
    const error = await mia.readResource({ uri: "atlas://documents/SECRET-1" }).then(() => assert.fail("it was there"), String);
    assert.doesNotMatch(error, /select|SECRET|away/i);
    const found = await call(mia, "search_documents", { query: "SECRET-2" });
    assert.equal(found.error, true);
    assert.doesNotMatch(found.text, /select|SECRET/i);
    assert.deepEqual(records.flatMap((one) => one.tools).map((one) => [one.tool, one.error]), [["read_document", "the query failed (42P01)"], ["search_documents", "the query failed (42P01)"]]);
    assert.doesNotMatch(JSON.stringify(records), /SECRET/);
  } finally { await db.execute(sql`ALTER TABLE away RENAME TO documents`); }
});
