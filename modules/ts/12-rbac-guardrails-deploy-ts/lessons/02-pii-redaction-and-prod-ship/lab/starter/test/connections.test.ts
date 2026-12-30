import assert from "node:assert/strict";
import { after, test } from "node:test";
import { sql } from "drizzle-orm";
import { Connections } from "../src/connections.ts";
import { people } from "../src/data.ts";
import { openDatabase } from "../src/db/open.ts";
import { connections as table } from "../src/db/schema.ts";
import { reasonOf } from "../src/errors.ts";
import { startOthers } from "../src/others.ts";
import { NotConnected, trackerAt } from "../src/tracker.ts";

const [mia, omar] = people as [(typeof people)[0], (typeof people)[0]];
const { db, close } = await openDatabase(), stops: (() => void)[] = [];
after(() => { stops.forEach((stop) => stop()); return close(); });
async function setUp(tokenSeconds = 900) {
  const others = await startOthers({ tokenSeconds });
  await db.delete(table);
  stops.push(others.stop);
  return { ...others, connections: new Connections(db, others.client), copy: new Connections(db, others.client) };
}
/** Somebody clicks on the page of the sign-in service. Returns what it sends back with the browser. */
async function click(address: URL | null, as: string) {
  assert(address, "start returns the address of the sign-in");
  const page = new URL(address);
  page.searchParams.set("as", as);
  return new URL((await fetch(page, { redirect: "manual" })).headers.get("location")!).searchParams;
}

test("the sign-in asks for one server and two scopes, and nothing more", async () => {
  const { connections, client } = await setUp(), address = await connections.start(mia);
  assert(address);
  const ask = Object.fromEntries(address.searchParams);
  assert.equal(address.origin, client.issuer);
  assert.deepEqual([ask.client_id, ask.resource, ask.redirect_uri, ask.code_challenge_method], ["atlas", client.server.href, client.redirectUrl, "S256"]);
  assert.deepEqual(ask.scope?.split(" ").sort(), ["tasks:create", "tasks:read"], "not tasks:delete");
  assert(ask.state);
  assert.notEqual((await connections.start(mia))!.searchParams.get("state"), ask.state, "a new one each time");
  assert.doesNotMatch(address.href, /only-for-the-lab/, "the secret never travels through the browser");
});

test("after the sign-in, this person is connected, at every copy, and nobody else", async () => {
  const { connections, copy, client } = await setUp();
  assert.equal(await connections.connected(mia), false);
  assert.equal(await copy.finish(mia, await click(await connections.start(mia), "mia")), true, "the browser may come back to another copy");
  assert.deepEqual([await connections.connected(mia), await copy.connected(mia), await connections.connected(omar)], [true, true, false]);
  assert.equal(await connections.start(mia), null, "no second sign-in");
  assert.equal((await trackerAt(client.server, connections).list(mia, AbortSignal.timeout(2000))).length, 2);
});

test("an answer that belongs to another sign-in connects nobody", async () => {
  const { connections } = await setUp();
  const answer = await click(await connections.start(omar), "mia"); // Omar sends Mia a link, and Mia clicks yes
  assert.equal(await connections.finish(mia, answer), false, "Mia's browser comes back, but Omar began");
  await connections.start(mia);
  assert.equal(await connections.finish(mia, answer), false);
  const changed = await click(await connections.start(mia), "mia");
  changed.delete("state");
  assert.equal(await connections.finish(mia, changed), false);
  const twice = await click(await connections.start(mia), "mia"), wrong = new URLSearchParams(twice);
  wrong.set("state", "guess");
  assert.equal(await connections.finish(mia, wrong), false);
  assert.equal(await connections.finish(mia, twice), false, "after a wrong answer, begin again");
  assert.deepEqual([await connections.connected(mia), await connections.connected(omar)], [false, false]);
});

test("a no, a wrong code or an answer from another service connects nobody", async () => {
  const { connections } = await setUp();
  assert.equal(await connections.finish(mia, await click(await connections.start(mia), "nobody")), false);
  for (const [name, value] of [["code", "guess"], ["iss", "http://evil.example"]] as const) {
    const answer = await click(await connections.start(mia), "mia");
    answer.set(name, value);
    assert.equal(await connections.finish(mia, answer), false, name);
  }
  assert.equal(await connections.connected(mia), false);
});

test("after a wrong answer from the tracker, the next sign-in works again", async () => {
  const { connections, tracker } = await setUp(), [listener] = tracker.server.listeners("request") as ((...args: any[]) => void)[];
  let lie = true;
  tracker.server.removeAllListeners("request").on("request", (request, response) => {
    if (lie && request.url!.startsWith("/.well-known/")) response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ resource: `http://${request.headers.host}/mcp`, authorization_servers: ["http://127.0.0.1:1"] }));
    else listener!(request, response);
  });
  await assert.rejects(connections.start(mia));
  lie = false;
  assert.equal(await connections.finish(mia, await click(await connections.start(mia), "mia")), true);
});

test("two requests that need a new token at the same moment both work", async () => {
  const { connections, copy, client } = await setUp(1), go = () => AbortSignal.timeout(4000);
  await connections.finish(mia, await click(await connections.start(mia), "mia"));
  for (let round = 0; round < 3; round++) {
    await new Promise((next) => setTimeout(next, 1100));
    const lists = await Promise.all([connections, copy, connections].map((one) => trackerAt(client.server, one).list(mia, go())));
    assert.deepEqual(lists.map((one) => one.length), [2, 2, 2], `round ${round}`);
    assert.equal(await connections.connected(mia), true);
  }
  // A new token can be refused at once, because it was already old. And somebody else's new one can still be on its way to the database.
  const slow = await setUp(), listener = slow.tracker.server.listeners("request")[0] as (request: unknown, response: unknown) => void, { tokensOf } = slow.connections;
  await slow.connections.finish(mia, await click(await slow.connections.start(mia), "mia"));
  let refusals = 2, looks = 0;
  slow.tracker.server.removeAllListeners("request").on("request", (request, response) => {
    if (request.url === "/mcp" && refusals-- > 0) response.writeHead(401, { "www-authenticate": "Bearer" }).end();
    else listener(request, response);
  });
  slow.connections.tokensOf = async (person) => (refusals <= 0 && ++looks <= 2 ? undefined : tokensOf(person));
  assert.equal((await trackerAt(slow.client.server, slow.connections).list(mia, go())).length, 2);
});

test("a token that allows too little is removed, so that a new sign-in can begin", async () => {
  const { connections, client, signIn } = await setUp();
  await connections.providerFor(mia).saveTokens({ access_token: await signIn.tokenFor({ app: "atlas", person: "mia", server: client.server.href, scope: "tasks:read" }), token_type: "Bearer" });
  await assert.rejects(trackerAt(client.server, connections).create(mia, { title: "a", because: "b" }, "key", AbortSignal.timeout(3000)), NotConnected);
  assert.equal(await connections.connected(mia), false);
});

test("our secret goes only to the sign-in service that we know", async () => {
  const { connections, client } = await setUp(), provider = connections.providerFor(mia);
  assert.equal((await provider.clientInformation({ issuer: client.issuer }))!.client_id, "atlas");
  assert.equal(await provider.clientInformation({ issuer: "http://evil.example" }), undefined);
  assert.equal(await provider.clientInformation(), undefined);
});

test("when the token has ended, Atlas gets a new one by itself, until the person removes Atlas", async () => {
  const { connections, client, signIn } = await setUp(1), tracker = trackerAt(client.server, connections), go = () => AbortSignal.timeout(3000);
  assert.equal(await connections.finish(mia, await click(await connections.start(mia), "mia")), true);
  const token = async () => (await connections.providerFor(mia).tokens())?.access_token, first = await token();
  await new Promise((next) => setTimeout(next, 1100));
  assert.equal((await tracker.list(mia, go())).length, 2);
  assert.notEqual(await token(), first);
  signIn.forgetApps();
  await new Promise((next) => setTimeout(next, 1100));
  await assert.rejects(tracker.list(mia, go()), NotConnected);
  assert.equal(await connections.connected(mia), false);
  assert(await connections.start(mia), "so a new sign-in can begin");
});

test("when a token can't be saved, the log doesn't get it", async () => {
  const { connections } = await setUp(), tokens = { access_token: "SECRET", token_type: "Bearer" };
  await db.execute(sql`ALTER TABLE connections RENAME COLUMN tokens TO away`);
  try {
    const error = await Promise.resolve(connections.providerFor(mia).saveTokens(tokens)).then(() => assert.fail("it was saved"), (error) => error);
    assert.match(String(error), /SECRET/, "Drizzle's message has it");
    assert.equal(reasonOf(error), "the query failed (42703)");
  } finally { await db.execute(sql`ALTER TABLE connections RENAME COLUMN away TO tokens`); }
});
