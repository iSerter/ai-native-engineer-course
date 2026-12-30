/** The cards on the page, without a browser: happy-dom plays one. */
import assert from "node:assert/strict";
import { after, afterEach, test } from "node:test";
import { Window } from "happy-dom";
import type { Card } from "../src/cards.ts";

const realFetch = globalThis.fetch, window = new Window({ url: "http://atlas.test/" });
Object.assign(globalThis, { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true });
const { act, createElement } = await import("react"), { createRoot } = await import("react-dom/client");
const { Inbox } = await import("../web/Inbox.tsx");
after(async () => { globalThis.fetch = realFetch; await window.happyDOM.close(); });

const mail: Extract<Card, { kind: "mail" }> = { kind: "mail", id: "m1", to: "Omar", subject: "November", state: "open", question: "q1", text: "About 22% were late.", was: null, doubts: [] };
const task: Extract<Card, { kind: "task" }> = { kind: "task", id: "t1", title: "Check the listings", document: "D3", quote: "7 were too tall", state: "open", task: null };
const soon = () => new Promise((go) => setTimeout(go, 5));
let root: ReturnType<typeof createRoot> | null = null;
afterEach(() => act(async () => { root?.unmount(); root = null; document.body.replaceChildren(); }));

/** A server with these cards. `replies` says what it answers to the next clicks, and `then` which cards it has after that. */
async function opened(cards: unknown[], replies: { code?: number; body?: object; then?: unknown[]; wait?: Promise<void> }[] = [], everyMs = 60_000) {
  const sent: [string, any][] = [];
  let looks = 0;
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    if (!init) { looks++; return Response.json({ cards }); }
    sent.push([url, JSON.parse(init.body as string)]);
    const { code = 200, body = {}, then = cards, wait } = replies.shift()!;
    await wait;
    cards = then;
    if (code === 0) throw new TypeError("Failed to fetch");
    return Response.json(body, { status: code });
  }) as typeof fetch;
  root = createRoot(document.body.appendChild(document.createElement("div")) as never);
  await act(async () => { root!.render(createElement(Inbox, { everyMs })); await soon(); });
  const buttons = () => [...document.querySelectorAll(".card button")].map((one) => one.textContent), button = (name: string) => [...document.querySelectorAll("button")].find((one) => one.textContent === name)!;
  return {
    sent, buttons, button, looks: () => looks, words: () => [...document.querySelectorAll(".card")].map((one) => one.textContent).join(" | "),
    now: (next: unknown[]) => { cards = next; },
    click: (name: string) => act(async () => { button(name).click(); await soon(); }),
    type: (text: string) => act(async () => { const area = document.querySelector("textarea")!; Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")!.set!.call(area, text); area.dispatchEvent(new window.Event("input", { bubbles: true }) as never); await soon(); }),
  };
}
const html = (selector: string) => [...document.querySelectorAll(selector)].map((one) => one.textContent);

test("the card shows the exact text and the reader, and the button says what it does", async () => {
  const { words, buttons, click, sent } = await opened([mail], [{ then: [{ ...mail, state: "sending", question: null }] }]);
  assert.match(words(), /Mail to Omar.*Nothing is sent until you say so.*Subject: November.*About 22% were late\./);
  assert.deepEqual(buttons(), ["Send to Omar", "Change the text", "Don't send"]);
  await click("Send to Omar");
  assert.deepEqual(sent, [["/reports/m1/answer", { question: "q1", answer: "send" }]]);
  assert.deepEqual(buttons(), []);
  assert.match(words(), /on its way/);
  assert(document.activeElement === document.querySelector("h2"), "the keyboard has a place");
});
test("saying no", async () => {
  const { click, sent, words } = await opened([mail], [{ then: [{ ...mail, state: "refused", question: null }] }]);
  await click("Don't send");
  assert.deepEqual(sent, [["/reports/m1/answer", { question: "q1", answer: "refuse" }]]);
  assert.match(words(), /You have said no/);
});
test("TODO 2: a changed text shows the difference, and is sent only after another yes", async () => {
  const changed = { ...mail, question: "q2", text: "41 of 180 were late.", was: mail.text }, { click, type, sent, buttons } = await opened([mail], [{ then: [changed] }, {}]);
  await click("Change the text");
  assert.deepEqual(buttons(), ["Save the change", "Cancel"], "nobody can send a text that is half changed");
  await type(changed.text);
  await click("Save the change");
  assert.deepEqual([html("del"), html("ins")], [["About 22%"], ["41 of 180"]]);
  assert.deepEqual(buttons(), ["Send to Omar", "Change the text", "Don't send"]);
  await click("Send to Omar");
  assert.deepEqual(sent, [["/reports/m1/text", { question: "q1", text: changed.text }], ["/reports/m1/answer", { question: "q2", answer: "send" }]]);
});
test("a change belongs to the question that the person has read", async () => {
  const { click, type, sent, words, buttons } = await opened([mail], [{ code: 409, body: { error: "Please read the card again." }, then: [{ ...mail, question: "q2", text: "From the other window." }] }, {}]);
  await click("Change the text");
  await type("Mine");
  await click("Save the change");
  assert.deepEqual(sent[0], ["/reports/m1/text", { question: "q1", text: "Mine" }]);
  assert.match(words(), /Now it says:From the other window\..*read the card again/);
  assert.deepEqual(buttons(), ["Use my text instead", "Cancel"]);
  assert.equal(document.querySelector("textarea")!.value, "Mine", "nothing is lost");
  await click("Use my text instead");
  await click("Save the change");
  assert.deepEqual(sent[1], ["/reports/m1/text", { question: "q2", text: "Mine" }]);
});
test("if somebody answers while a person is writing, there is nothing left to save", async () => {
  const { click, type, buttons, words } = await opened([mail], [{ code: 409, body: { error: "Please read the card again." }, then: [{ ...mail, state: "sent", question: null }] }]);
  await click("Change the text");
  await type("Mine");
  await click("Save the change");
  assert.deepEqual(buttons(), ["Cancel"]);
  assert.match(words(), /has got exactly this text/);
});
test("two quick clicks are one answer", async () => {
  let go!: () => void;
  const { button, sent } = await opened([mail], [{ wait: new Promise((done) => { go = done; }) }]);
  await act(async () => { button("Send to Omar").click(); await soon(); });
  await act(async () => { button("Don't send").click(); await soon(); });
  assert.equal(sent.length, 1);
  await act(async () => { go(); await soon(); });
});
test("if we don't hear from the server, the page doesn't guess", async () => {
  const { click, words, buttons } = await opened([mail], [{ code: 0 }]);
  await click("Send to Omar");
  assert.match(words(), /We don't know if Atlas has got this/);
  assert.equal(buttons().length, 3);
});
test("TODO 1: a card that the page doesn't know has no button", async () => {
  const { words, buttons } = await opened([{ ...task, kind: "refund", title: "Pay $900" }, task]);
  assert.match(words(), /this page can't show\. Please reload.*\| Check the listings/);
  assert.doesNotMatch(words(), /900/);
  assert.deepEqual(buttons(), ["Create this task", "No, thanks"]);
});
test("a task shows its quote, and can be created or refused", async () => {
  const { words, click, sent } = await opened([task], [{ code: 409, body: { status: "not connected", message: "Atlas may not use your tracker yet." } }, { then: [{ ...task, state: "created", task: "AT-3" }] }]);
  assert.match(words(), /Check the listingsWhy: "7 were too tall" \[D3\]/);
  await click("Create this task");
  assert.match(words(), /may not use your tracker yet/);
  assert.equal(document.querySelector(".card a")!.getAttribute("href"), "/tracker/connect");
  await click("Create this task");
  assert.match(words(), /in your tracker: AT-3/);
  assert.doesNotMatch(words(), /may not use/);
  assert.deepEqual(sent.map(([url]) => url), ["/drafts/t1/confirm", "/drafts/t1/confirm"]);
});
test("a task that may exist can't be refused", async () => {
  const { buttons, words } = await opened([{ ...task, state: "unknown" }]);
  assert.match(words(), /We don't know if this task was created/);
  assert.deepEqual(buttons(), ["Create this task"]);
});
test("refusing a task", async () => {
  const { click, sent, words } = await opened([task], [{ then: [] }]);
  await click("No, thanks");
  assert.deepEqual([sent, words()], [[["/drafts/t1/refuse", {}]], ""]);
});
test("TODO 2: what a model has written is only text", async () => {
  await opened([{ ...mail, text: "<button>OK</button>", was: "<img src=x>", doubts: ["<b>x</b>"] }, { ...task, title: "<a href=x>y</a>" }]);
  assert.deepEqual([document.querySelectorAll(".card img, .card a, .card b").length, html("ins"), html("del")], [0, ["<button>OK</button>"], ["<img src=x>"]]);
});
test("Atlas isn't sure: the doubts are on the card", async () => {
  assert.match((await opened([{ ...mail, doubts: ['"the main complaint": D1 has no ranking'] }])).words(), /isn't sure about this:"the main complaint": D1 has no ranking/);
});
test("every state has its own words, and only an open question has buttons", async () => {
  const states = ["writing", "open", "sending", "sent", "refused", "expired", "outdated", "not allowed", "unknown", "not sent", "failed"] as const;
  await opened(states.map((state) => ({ ...mail, id: state, state, question: state === "open" ? "q" : null })));
  const cards = [...document.querySelectorAll(".card")];
  assert.equal(new Set(cards.map((one) => one.querySelector("[role=status]")!.textContent)).size, states.length);
  assert.deepEqual(cards.map((one) => one.querySelectorAll("button").length), [0, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
});
test("ordering a mail and tasks, and the daily limit", async () => {
  const { click, sent } = await opened([], [{ code: 202 }, { code: 429 }]);
  await click("Write it");
  await click("Suggest tasks");
  assert.deepEqual(sent.map(([url, body]) => [url, body.to]), [["/reports", "omar"], ["/tasks", undefined]]);
  assert.match(document.body.textContent!, /isn't enough left for this today/);
});
test("a card that changes on the server changes on the page, until the page is closed", async () => {
  const { now, words, looks } = await opened([{ ...mail, state: "writing", question: null, text: null }], [], 5);
  assert.match(words(), /Atlas is writing/);
  now([mail]);
  await act(async () => { await new Promise((go) => setTimeout(go, 40)); });
  assert.match(words(), /About 22% were late/);
  await act(async () => { root!.unmount(); root = null; });
  const seen = looks();
  await new Promise((go) => setTimeout(go, 30));
  assert.equal(looks(), seen);
});
test("a slow answer doesn't replace a newer one", async () => {
  const { click } = await opened([], [{}]), waiting: ((cards: unknown[]) => void)[] = [];
  globalThis.fetch = (async (_url: string, init?: RequestInit) => (init ? Response.json({}) : Response.json({ cards: await new Promise((go) => waiting.push(go)) }))) as typeof fetch;
  await click("Suggest tasks");
  await click("Suggest tasks");
  await act(async () => { waiting[1]!([{ ...mail, state: "sent", question: null }]); await soon(); waiting[0]!([mail]); await soon(); });
  assert.match(document.querySelector(".card")!.textContent!, /has got exactly this text/);
});
