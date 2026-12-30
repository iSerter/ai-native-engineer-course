import assert from "node:assert/strict";
import { once } from "node:events";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, test } from "node:test";
import { Connections } from "../src/connections.ts";
import { people } from "../src/data.ts";
import { openDatabase } from "../src/db/open.ts";
import { connections as table } from "../src/db/schema.ts";
import { startOthers } from "../src/others.ts";
import { NoAnswer, NotConnected, trackerAt } from "../src/tracker.ts";

const [mia, omar] = people as [(typeof people)[0], (typeof people)[0]], stops: (() => void)[] = [];
const { db, close } = await openDatabase();
after(() => { stops.forEach((stop) => stop()); return close(); });
const task = { title: "Call the carrier", because: "a quote" };
/** The signal of our own request. It ends after a while, so that a test can fail but not hang. */
const go = () => AbortSignal.timeout(2000);

/** The stand-in tracker, with Mia connected. `before` can answer a tool call itself, by returning true. */
async function real({ loseAnswers = 0, tryMs = 500, tokenSeconds = 900, scope = "tasks:read tasks:create", before = (_call: number, _response: http.ServerResponse): boolean => false } = {}) {
  const others = await startOthers({ loseAnswers, tokenSeconds }), connections = new Connections(db, others.client);
  await db.delete(table);
  let calls = 0;
  const [answer] = others.tracker.server.listeners("request") as ((request: http.IncomingMessage, response: http.ServerResponse) => void)[];
  others.tracker.server.removeAllListeners("request").on("request", (request, response) => { if (request.headers["mcp-method"] !== "tools/call" || !before(++calls, response)) answer!(request, response); });
  stops.push(others.stop);
  const connect = async (person: typeof mia, seconds?: number) => connections.providerFor(person).saveTokens({ access_token: await others.signIn.tokenFor({ app: "atlas", person: person.id, server: others.client.server.href, scope }, seconds), token_type: "Bearer" });
  await connect(mia);
  return { ...others, connections, connect, calls: () => calls, tasks: others.tracker.tasks, tracker: trackerAt(others.client.server, connections, tryMs) };
}

test("it lists the tasks of the person's team and creates new ones", async () => {
  const { tracker, connect } = await real();
  assert.equal((await tracker.list(mia, go())).length, 2);
  assert.equal(await tracker.create(mia, task, "a", go()), "AT-3");
  assert.equal((await tracker.list(mia, go())).at(-1), task.title);
  await connect(omar);
  assert.deepEqual(await tracker.list(omar, go()), [], "the token says that Omar is in another team");
});

test("without this person's own token it doesn't even ask", async () => {
  const { tracker, calls } = await real();
  await assert.rejects(tracker.list(omar, go()), NotConnected);
  assert.equal(calls(), 0);
});

test("a token that the tracker doesn't take means a new sign-in, not a second try", async () => {
  for (const [scope, seconds] of [["tasks:read", 900], ["tasks:read tasks:create", -5]] as const) {
    const { tracker, connect, tasks } = await real({ scope });
    await connect(mia, seconds);
    await assert.rejects(tracker.create(mia, task, "a", go()), NotConnected);
    assert.equal(tasks.length, 2);
  }
});

test("if the answer gets lost, it asks again and there is still one task", async () => {
  const { tracker, tasks } = await real({ loseAnswers: 1 });
  assert.equal(await tracker.create(mia, task, "a", go()), "AT-3");
  assert.equal(tasks.length, 3);
});

test("after two lost answers it gives up, and says that it doesn't know", async () => {
  const { tracker, calls, connections, stop } = await real({ before: () => true }), started = performance.now();
  await assert.rejects(tracker.create(mia, task, "a", go()), NoAnswer);
  assert.equal(calls(), 2);
  assert(performance.now() - started < 1500);
  await assert.rejects(trackerAt(new URL("http://127.0.0.1:1/mcp"), connections, 100).list(mia, go()), NoAnswer);
  stop();
  await assert.rejects(tracker.list(mia, go()), NoAnswer);
});

test("a second try helps after an error, or an answer that we can't read", async () => {
  for (const [code, body] of [[500, ""], [503, "<h1>Sorry</h1>"], [429, "{}"], [200, "<h1>Hello</h1>"], [200, '{"id":']] as const) {
    const { tracker, calls, tasks } = await real({ before: (call, response) => { if (call > 1) return false; response.writeHead(code, { "content-type": "application/json" }).end(body); return true; } });
    assert.equal(await tracker.create(mia, task, "a", go()), "AT-3", `${code} ${body}`);
    assert.deepEqual([calls(), tasks.length], [2, 3]);
  }
});

test("when the tracker says no, that is a mistake of ours", async () => {
  const { tracker, calls } = await real();
  await tracker.create(mia, task, "a", go());
  await assert.rejects(tracker.create(mia, { ...task, title: "Something else" }, "a", go()), (error) => !(error instanceof NoAnswer) && /refused create_task/.test(String(error)));
  assert.equal(calls(), 2);
});

test("it stops when our own request has ended", async () => {
  const { tracker, calls } = await real({ tryMs: 1000, before: () => true }), end = new AbortController();
  const started = performance.now(), work = tracker.create(mia, task, "a", end.signal);
  setTimeout(() => end.abort(new Error("too late")), 200);
  await assert.rejects(work, /too late/);
  assert(performance.now() - started < 600, "it doesn't wait for the time limit");
  await new Promise((next) => setTimeout(next, 250));
  assert.equal(calls(), 1);
});
