/** The page, without a browser: happy-dom plays one. */
import assert from "node:assert/strict";
import { after, afterEach, beforeEach, test } from "node:test";
import { Window } from "happy-dom";
import { eventOf } from "../src/events.ts";
import type { Sentence } from "../src/brief.ts";
import type { Brief } from "../src/briefs.ts";
import type { Shown } from "../web/ask.ts";

const realFetch = globalThis.fetch, window = new Window({ url: "http://atlas.test/" });
Object.assign(globalThis, { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true });
const { act, createElement } = await import("react"), { createRoot } = await import("react-dom/client"), { renderToStaticMarkup } = await import("react-dom/server");
const { verdict } = await import("../web/Source.tsx"), { App } = await import("../web/App.tsx"), { BriefCard } = await import("../web/BriefCard.tsx"), { askAtlas } = await import("../web/ask.ts");
after(async () => { globalThis.fetch = realFetch; await window.happyDOM.close(); });

const running = { status: "running", step: "write", documents: ["Returns, November"], text: "22 lamps came back [D3].", attempt: 1 } satisfies Shown;
const point: Sentence = { n: 0, claim: "22 lamps came back", document: "D3", quote: "22 lamps came back", unknown: [], was: null };
const done = { status: "done", id: "b1", question: "Why?", text: "22 lamps came back [D3].", points: [point], sources: ["D3"], missing: [], notRead: [], partial: false, version: 1, canUndo: false } satisfies Shown;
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
/** Opens the page. After the test it is closed, also if the test has failed. */
let root: ReturnType<typeof createRoot> | null = null;
async function openPage() {
  root = createRoot(document.body.appendChild(document.createElement("div")) as never);
  await act(async () => { root!.render(createElement(App)); await soon(); });
}
const close = () => act(async () => { root?.unmount(); root = null; document.body.replaceChildren(); window.location.hash = ""; });
afterEach(close);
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

const html = (brief: Shown) => renderToStaticMarkup(createElement(BriefCard, { question: "Why?", brief, note: "", onStop() {}, onAgain() {}, onChange: async () => true })).replace(/<\/?button[^>]*>/g, "").replaceAll("&#x27;", "'");
test("every state has its own words, and says what to do next", () => {
  const cases: [Shown, RegExp, RegExp?][] = [
    [{ ...running, step: "search", documents: [], text: "" }, /Searching your documents/],
    [running, /Found 1 document\. Writing/, /Reading: Returns, November.*22 lamps came back/],
    [{ ...running, attempt: 2, text: "" }, /first try didn't work\. Trying again/],
    [done, /Finished\./, /22 lamps came back/],
    [{ ...done, missing: ["a price"], notRead: ["The contract"], partial: true }, /may be missing/, /22 lamps came back.*don't say:.*a price.*Too long to read:.*The contract/],
    [{ status: "nothing found", missing: null, notRead: [], dropped: [] }, /say nothing about this.*Try other words/],
    [{ status: "refused", reason: "daily limit" }, /isn't enough left for this today.*Tomorrow/],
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
  const page = () => document.body.textContent!;
  const click = (name: string) => act(async () => { [...document.querySelectorAll("button")].find((one) => one.textContent === name)!.click(); await soon(); });
  await openPage();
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
  assert(document.activeElement === stop, "the keyboard stays where it was");
  await click("Stop");
  assert(asked[0]!.init.signal!.aborted, "the server hears about it");
  await click("Ask again");
  await click("Ask");
  assert.deepEqual(asked.map((one) => one.init.signal!.aborted), [true, true, false]);
  await act(async () => { asked[2]!.send(done); asked[2]!.end(); await soon(); });
  assert.match(page(), /22 lamps came back \[D3\]/);
  assert.match(page(), /Finished/);
  assert.equal(window.location.hash, "#b1", "so it is still there after a reload");
  assert.doesNotMatch(page(), /Writing/);
  await click("Ask again");
  await close();
  assert(asked[3]!.init.signal!.aborted, "leaving the page stops it");
});
test("TODO 3: nothing appears after Stop, even if the server goes on", async () => {
  let out!: ReadableStreamDefaultController<Uint8Array>;
  globalThis.fetch = async () => new Response(new ReadableStream({ start(controller) { out = controller; } })); // it never looks at the signal
  const click = (name: string) => act(async () => { [...document.querySelectorAll("button")].find((one) => one.textContent === name)!.click(); await soon(); });
  await openPage();
  await click("Ask");
  await click("Stop");
  await act(async () => { out.enqueue(new TextEncoder().encode(eventOf(running))); await soon(); });
  assert.match(document.body.textContent!, /You have stopped/);
  assert.doesNotMatch(document.body.textContent!, /22 lamps/);
});

const paper = { id: "D3", team: "support" as const, title: "Returns, November", text: "In November, 22 lamps came back. Nine had a cracked shade." };
/** A server with one saved brief. `answers` says what it does with the next changes. */
async function opened(brief: Brief, answers: (object | number | "broken")[] = [], file: object | number | "broken" = paper) {
  const sent: any[] = [], reply = (one: object | number | "broken", code = 200) => { if (one === "broken") throw new TypeError("Failed to fetch"); return typeof one === "number" ? new Response("{}", { status: one }) : Response.json(one, { status: code }); };
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    if (url === "/documents/D3") return reply(file);
    if (!init) return url === `/briefs/${brief.id}` ? reply(brief) : reply(404);
    sent.push(JSON.parse(init.body as string));
    const next = answers.shift()!;
    return reply(next, typeof next === "object" && "status" in next && next.status === "changed elsewhere" ? 409 : 200);
  }) as typeof fetch;
  window.location.hash = `#${brief.id}`;
  await openPage();
  const card = () => document.querySelector(".card")!, button = (name: string) => [...document.querySelectorAll("button")].find((one) => one.textContent === name)!;
  return {
    sent, button, words: () => card().textContent!, status: () => card().querySelector("[role=status]")!.textContent, mark: () => card().querySelector("mark")?.textContent,
    click: (name: string) => act(async () => { button(name).click(); await soon(); }),
    type: (text: string) => act(async () => { const area = card().querySelector("textarea")!; Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")!.set!.call(area, text); area.dispatchEvent(new window.Event("input", { bubbles: true }) as never); await soon(); }),
  };
}
const changed: Brief = { ...done, version: 2, canUndo: true, text: "Some lamps came back [D3].", points: [{ ...point, claim: "Some lamps came back", was: point.claim }] };

test("a saved brief is there again after a reload, and a click shows the quote in its document", async () => {
  const { click, button, words, mark } = await opened(done);
  assert.match(words(), /22 lamps came back \[D3\]/);
  assert.equal(mark(), undefined);
  await click("[D3]");
  assert.deepEqual([mark(), button("[D3]").getAttribute("aria-expanded")], ["22 lamps came back", "true"]);
  assert.match(words(), /Returns, November.*Nine had a cracked shade/);
  await click("[D3]");
  assert.equal(mark(), undefined);
});
test("doubts are visible without a click", async () => {
  const { words } = await opened({ ...done, points: [{ ...point, unknown: ["40", "50"] }, { ...point, n: 1, was: "x" }] });
  assert.match(words(), /\[D3, check 40 and 50\].*\[D3, changed by you\]/);
});
test("changing a sentence, and taking it back", async () => {
  const { sent, click, type, words, status, button } = await opened(done, [{ status: "saved", brief: changed }, { status: "saved", brief: { ...done, version: 3 } }]);
  await click("Undo");
  assert.equal(sent.length, 0, "there is nothing to take back");
  await click("[D3]");
  await click("Change");
  await type("Some lamps came back");
  await click("Save");
  assert.match(words(), /Some lamps came back \[D3, changed by you\].*Atlas wrote: 22 lamps came back/);
  assert.equal(status(), "Saved as version 2.");
  assert(document.activeElement === button("Change"), "the keyboard is back where it was");
  await click("Undo");
  assert.deepEqual(sent, [{ version: 1, n: 0, claim: "Some lamps came back" }, { version: 2, undo: true }]);
  assert.match(words(), /22 lamps came back \[D3\]/);
});
test("two quick clicks are one change", async () => {
  const { sent, button } = await opened({ ...changed, canUndo: true }, [{ status: "saved", brief: { ...done, version: 3 } }]);
  await act(async () => { button("Undo").click(); button("Undo").click(); await soon(); });
  assert.deepEqual(sent, [{ version: 2, undo: true }]);
});
test("a saved change doesn't bring the old brief back after a new question", async () => {
  const { click } = await opened(changed, [{ status: "saved", brief: { ...done, version: 3 } }]), server = globalThis.fetch;
  let answer!: () => void;
  globalThis.fetch = async (url, init) => { if (url === "/briefs") return new Response(eventOf({ ...done, id: "b2", text: "", points: [] })); await new Promise<void>((go) => { answer = go; }); return server(url, init); };
  await click("Undo");
  await click("Ask");
  await act(async () => { answer(); await soon(); });
  assert.match(document.querySelector(".card")!.textContent!, /You have removed every sentence/, "the new brief is still there");
});
test("the words about an old change disappear with a new question", async () => {
  const { click, status } = await opened(changed, [{ status: "saved", brief: { ...done, version: 3 } }]);
  await click("Undo");
  assert.equal(status(), "Saved as version 3.");
  globalThis.fetch = async () => new Response(eventOf(done));
  await click("Ask");
  assert.equal(status(), "Finished.");
});
test("a document that isn't there any more, and one that we can't open", async () => {
  for (const [answer, text] of [[404, /can't open this document any more/], [500, /couldn't open the document/], ["broken", /couldn't open the document/]] as const) {
    const { click, words } = await opened(done, [], answer);
    await click("[D3]");
    assert.match(words(), text);
    await close();
  }
});
test("a sentence that couldn't be removed stays open", async () => {
  const { click, words } = await opened(done, ["broken"]);
  await click("[D3]");
  await click("Remove");
  assert.match(words(), /don't know if this was saved.*22 lamps came back \[D3\].*Nine had a cracked shade/);
});
test("removing a sentence", async () => {
  const { sent, click, words, button } = await opened(done, [{ status: "saved", brief: { ...changed, points: [], text: "" } }]);
  await click("[D3]");
  await click("Remove");
  assert.deepEqual(sent, [{ version: 1, n: 0, claim: null }]);
  assert.match(words(), /You have removed every sentence/);
  assert(document.activeElement === button("Undo"));
});
test("if a change isn't saved, the page says so, and the new text stays in the form", async () => {
  const { sent, click, type, words, status } = await opened(done, ["broken", 500, { status: "changed elsewhere", brief: changed }]);
  await click("[D3]");
  await click("Change");
  await type("Lamps came back");
  for (const text of [/don't know if this was saved.*try again/, /don't know if this was saved.*try again/, /newer version.*check if it still needs your change/]) {
    await click("Save");
    assert.match(status()!, text);
    assert.equal(document.querySelector("textarea")!.value, "Lamps came back");
  }
  assert.match(words(), /Some lamps came back/, "the newest version is on the page");
  assert.deepEqual(sent.map((one) => one.version), [1, 1, 1]);
});
test("what a person has typed stays, also when they look at another sentence or another window removes this one", async () => {
  const other = { ...point, n: 1, document: "D4" }, { click, type, words } = await opened({ ...done, points: [point, other] }, [{ status: "changed elsewhere", brief: { ...changed, points: [other] } }]);
  await click("[D3]");
  await click("Change");
  await type("Lamps came back");
  await click("[D4]");
  assert.equal(document.querySelector("textarea"), null);
  await click("[D3]");
  assert.equal(document.querySelector("textarea")!.value, "Lamps came back");
  await click("Save");
  assert.match(words(), /isn't in the brief any more\. You had written: Lamps came back/);
});
test("a brief that isn't there leaves the page empty", async () => {
  window.location.hash = "#other";
  globalThis.fetch = async () => new Response("{}", { status: 404 });
  await openPage();
  assert.equal(document.querySelector(".card"), null);
});
test("TODO 2: the page says only what code knows about a sentence", () => {
  const cases: [Parameters<typeof verdict>, RegExp][] = [
    [[point, null, false], /Opening/],
    [[point, "lost", false], /couldn't open.*Click \[D3\] twice/],
    [[point, "gone", false], /can't open this document any more/],
    [[{ ...point, claim: "40 lamps" }, paper, false], /has changed.*no longer says: "22 lamps came back"/],
    [[{ ...point, claim: "40 lamps" }, paper, true], /^40 isn't in this document.*Atlas may have calculated it/],
    [[{ ...point, claim: "40 or 50 lamps", was: "x" }, paper, true], /^40 and 50 aren't in this document\. Please check/],
    [[{ ...point, was: "x" }, paper, true], /You have changed.*what Atlas used/],
    [[point, { ...paper, text: "Lamps came back." }, true], /^22 isn't in this document/],
    [[point, paper, true], /really in this document\. Do they say the same/],
  ];
  for (const [input, words] of cases) assert.match(verdict(...input), words);
});
