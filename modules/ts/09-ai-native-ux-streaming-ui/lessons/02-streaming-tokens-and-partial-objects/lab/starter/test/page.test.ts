/** The page, without a browser: happy-dom plays one. */
import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import { Window } from "happy-dom";
import { eventOf } from "../src/events.ts";
import type { Shown } from "../web/ask.ts";

const realFetch = globalThis.fetch, window = new Window({ url: "http://atlas.test/" });
Object.assign(globalThis, { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true });
const { act, createElement } = await import("react"), { createRoot } = await import("react-dom/client"), { renderToStaticMarkup } = await import("react-dom/server");
const { App } = await import("../web/App.tsx"), { BriefCard } = await import("../web/BriefCard.tsx"), { askAtlas } = await import("../web/ask.ts");
after(async () => { globalThis.fetch = realFetch; await window.happyDOM.close(); });

const running = { status: "running", step: "write", documents: ["Returns, November"], text: "22 lamps came back [D3].", attempt: 1 } satisfies Shown;
const done = { status: "done", text: "22 lamps came back [D3].", sources: ["D3"], missing: [], notRead: [], partial: false, dropped: [] } satisfies Shown;
type Server = { url: string; init: RequestInit; send: (state: object) => void; end: () => void; cut: () => void };
/** A server that says what the test tells it to say. */
let asked: Server[] = [];
beforeEach(() => {
  asked = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    let out!: ReadableStreamDefaultController<Uint8Array>;
    const body = new ReadableStream<Uint8Array>({ start(controller) { out = controller; } });
    init.signal?.addEventListener("abort", () => { try { out.error(new Error("aborted")); } catch {} });
    asked.push({ url, init, send: (state) => out.enqueue(new TextEncoder().encode(eventOf(state))), end: () => out.close(), cut: () => out.error(new TypeError("network error")) });
    return new Response(body);
  }) as typeof fetch;
});
const soon = () => new Promise((go) => setTimeout(go, 5));
async function ask(play: (server: Server) => void, signal = new AbortController().signal) {
  const shown: Shown[] = [], work = askAtlas("Why?", signal, (now) => shown.push(now));
  await soon();
  play(asked[0]!);
  await Promise.race([work, new Promise((_, no) => setTimeout(() => no(new Error("it never ended")), 500))]);
  return shown.map((one) => ("reason" in one ? `${one.status}: ${one.reason}` : one.status));
}

test("the page asks for a stream, and shows each state until the last one", async () => {
  assert.deepEqual(await ask((server) => { server.send(running); server.send(done); server.end(); }), ["running", "running", "done"]);
  const { url, init } = asked[0]!;
  assert.deepEqual([url, init.method, (init.headers as any).accept, init.body], ["/briefs", "POST", "text/event-stream", '{"question":"Why?"}']);
});
test("TODO 3: if the stream ends without a result, the page says so", async () => {
  assert.deepEqual(await ask((server) => { server.send(running); server.end(); }), ["running", "running", "stopped: connection lost"]);
});
test("TODO 3: the points that have arrived stay on the page", async () => {
  const shown: Shown[] = [], work = askAtlas("Why?", new AbortController().signal, (now) => shown.push(now));
  await soon();
  asked[0]!.send(running);
  await soon();
  asked[0]!.cut();
  await work;
  assert.deepEqual(shown.at(-1), { status: "stopped", reason: "connection lost", text: "22 lamps came back [D3]." });
});
test("TODO 3: if the connection breaks, the page says so", async () => {
  assert.deepEqual(await ask((server) => { server.send(running); server.cut(); }), ["running", "running", "stopped: connection lost"]);
});
test("TODO 3: if there is no server at all, the page says so", async () => {
  globalThis.fetch = async () => { throw new TypeError("Failed to fetch"); };
  const shown: Shown[] = [];
  await askAtlas("Why?", new AbortController().signal, (now) => shown.push(now));
  assert.deepEqual(shown.at(-1), { status: "stopped", reason: "connection lost", text: "" });
});
test("TODO 3: a result stays, even if the connection breaks after it", async () => {
  assert.deepEqual(await ask((server) => { server.send(done); setTimeout(server.cut, 10); }), ["running", "done"]);
});
test("TODO 3: if the person has stopped it, the page doesn't call that a broken connection", async () => {
  const stop = new AbortController();
  assert.deepEqual(await ask((server) => { server.send(running); setTimeout(() => stop.abort(), 10); }, stop.signal), ["running", "running"]);
});
test("answers that are no stream", async () => {
  for (const [code, status] of [[401, "not signed in"], [500, "failed"], [400, "failed"]] as const) {
    globalThis.fetch = async () => new Response("{}", { status: code });
    const shown: Shown[] = [];
    await askAtlas("Why?", new AbortController().signal, (now) => shown.push(now));
    assert.deepEqual(shown.map((one) => one.status), ["running", status]);
  }
});

const html = (brief: Shown) => renderToStaticMarkup(createElement(BriefCard, { question: "Why?", brief, onStop() {}, onAgain() {} })).replaceAll("&#x27;", "'");
test("every state has its own words, and says what to do next", () => {
  const cases: [Shown, RegExp, RegExp?][] = [
    [{ ...running, step: "search", documents: [], text: "" }, /Searching your documents/],
    [running, /Found 1 document\. Writing/, /Reading: Returns, November.*22 lamps came back/],
    [{ ...running, attempt: 2, text: "" }, /first try didn't work\. Trying again/],
    [done, /Finished\./, /22 lamps came back/],
    [{ ...done, missing: ["a price"], notRead: ["The contract"], partial: true }, /may be missing/, /22 lamps came back.*don't say:.*a price.*Too long to read:.*The contract/],
    [{ status: "nothing found", missing: null, notRead: [], dropped: [] }, /say nothing about this.*Try other words/],
    [{ status: "refused", reason: "daily limit" }, /used all your briefs.*tomorrow/],
    [{ status: "refused", reason: "no documents" }, /found no document.*Try other words/],
    [{ status: "refused", reason: "too long", notRead: ["The contract"] }, /too long to read: The contract.*Ask about a shorter one/],
    [{ status: "stopped", reason: "cancelled" }, /You have stopped.*it counts/],
    [{ status: "stopped", reason: "too late" }, /took too long.*doesn't count.*ask again/],
    [{ status: "stopped", reason: "connection lost", text: "22 lamps came back [D3]." }, /connection broke.*may count/, /22 lamps came back/],
    [{ status: "failed" }, /didn't work.*doesn't count.*ask again/],
    [{ status: "not signed in" }, /sign in first/, /href="\/login\/mia"/],
    [{ status: "from a newer server" } as never, /reload the page/],
  ];
  const status = (brief: Shown) => /<p role="status">(.*?)<\/p>/.exec(html(brief))![1]!;
  for (const [brief, words, below = /./] of cases) {
    assert.match(status(brief), words);
    assert.match(html(brief), below);
  }
  assert.equal(new Set(cases.map(([brief]) => status(brief))).size, cases.length);
});
test("the model's text is only text", () => {
  assert.match(html({ ...running, text: "<img src=x>" }), /&lt;img src=x&gt;/);
});

test("TODO 3: clicking: ask, stop, ask again, and a new question replaces the old one", async () => {
  const root = createRoot(document.body.appendChild(document.createElement("div")) as never), page = () => document.body.textContent!;
  const click = (name: string) => act(async () => { [...document.querySelectorAll("button")].find((one) => one.textContent === name)!.click(); await soon(); });
  await act(async () => root.render(createElement(App)));
  await click("Ask");
  assert.match(page(), /Searching/);
  await act(async () => { asked[0]!.send(running); await soon(); });
  assert.match(page(), /Writing.*22 lamps/);
  await click("Ask again");
  assert.equal(asked.length, 1, "while it runs, this button does nothing");
  const stop = [...document.querySelectorAll("button")].find((one) => one.textContent === "Stop")!;
  stop.focus();
  await click("Stop");
  assert.match(page(), /You have stopped/);
  assert.equal(document.activeElement, stop, "the keyboard stays where it was");
  await click("Stop");
  assert(asked[0]!.init.signal!.aborted, "the server hears about it");
  await click("Ask again");
  await click("Ask");
  assert.deepEqual(asked.map((one) => one.init.signal!.aborted), [true, true, false]);
  await act(async () => { asked[2]!.send(done); asked[2]!.end(); await soon(); });
  assert.match(page(), /22 lamps came back \[D3\]/);
  assert.match(page(), /Finished/);
  assert.doesNotMatch(page(), /Writing/);
  await click("Ask again");
  await act(async () => root.unmount());
  assert(asked[3]!.init.signal!.aborted, "leaving the page stops it");
});
test("TODO 3: nothing appears after Stop, even if the server goes on", async () => {
  let out!: ReadableStreamDefaultController<Uint8Array>;
  globalThis.fetch = async () => new Response(new ReadableStream({ start(controller) { out = controller; } })); // it never looks at the signal
  const root = createRoot(document.body.appendChild(document.createElement("div")) as never);
  const click = (name: string) => act(async () => { [...document.querySelectorAll("button")].find((one) => one.textContent === name)!.click(); await soon(); });
  await act(async () => root.render(createElement(App)));
  await click("Ask");
  await click("Stop");
  await act(async () => { out.enqueue(new TextEncoder().encode(eventOf(running))); await soon(); });
  assert.match(document.body.textContent!, /You have stopped/);
  assert.doesNotMatch(document.body.textContent!, /22 lamps/);
  await act(async () => root.unmount());
});
