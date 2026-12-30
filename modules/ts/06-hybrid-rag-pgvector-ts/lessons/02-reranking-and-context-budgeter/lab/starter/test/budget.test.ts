import assert from "node:assert/strict";
import { test } from "node:test";
import { createBrief } from "../src/brief.ts";
import { fit, FOR_TEXTS, tokens } from "../src/budget.ts";
import { people, type Document } from "../src/data.ts";
import { Envelope } from "../src/envelope.ts";
import { INSTRUCTIONS, MAX_OUTPUT, promptFor, SCHEMA } from "../src/model.ts";
import { libraryOf } from "../src/library.ts";
import { DailyLimit } from "../src/rules.ts";

const QUESTION = "Who has to pay when a lamp that works fine is sent back?";
const paper = (id: string, words = 40): Document => ({ id, team: "support", title: `Paper ${id}`, text: "lamp ".repeat(words) });
const papers = Array.from({ length: 10 }, (_, i) => paper(`P${i + 1}`));
const ids = (list: Document[]) => list.map((one) => one.id).join(" ");
/** What really goes to the model for these documents, and room for the reply. */
const needed = (read: Document[]) => tokens(INSTRUCTIONS + JSON.stringify(SCHEMA) + promptFor(QUESTION, read)) + MAX_OUTPUT;

test("when everything fits, everything is read", () => {
  const plan = fit(QUESTION, papers, 20_000, Infinity);
  assert.equal(ids(plan.read), ids(papers));
  assert.deepEqual(plan.notRead, []);
  assert(plan.tokensIn + MAX_OUTPUT >= needed(papers), "the estimate counts the instructions, the schema, the question and the documents");
  assert(plan.tokensIn < 2 * needed(papers));
});

test("the prompt and the reply never need more than the window", () => {
  for (let window = needed([]); window < needed(papers) + 500; window += 50) {
    const { read, notRead } = fit(QUESTION, papers, window, Infinity);
    assert(needed(read) <= window, `a window of ${window} tokens`);
    assert.equal(ids([...read, ...notRead]), ids(papers), "every document is either read or not read");
    if (window > needed(papers.slice(0, 5)) + 200) assert(read.length >= 5, "and what fits is read");
  }
});

test("a document that is too long is left out whole, and the next one still gets a chance", () => {
  const { read, notRead } = fit(QUESTION, [paper("A"), paper("LONG", 5000), paper("B")], 4_000, Infinity);
  assert.equal(ids(read), "A B");
  assert.equal(ids(notRead), "LONG");
  assert.equal(read[0]!.text, paper("A").text);
});

test("TODO 3: a long document doesn't fill the prompt, even if the window is large", () => {
  const { read, notRead, tokensIn, textTokens } = fit(QUESTION, [paper("LONG", 20_000), paper("A"), paper("B")], 1_000_000);
  assert.equal(ids(read), "A B", "it is left out whole, and the next ones still get a chance");
  assert.equal(ids(notRead), "LONG");
  assert(textTokens > 0 && textTokens < tokensIn && tokensIn < 2_000, `${textTokens} of ${tokensIn}`);
});

test("TODO 3: many short documents stay below the limit too, and the best ones go in first", () => {
  const { read, notRead, textTokens } = fit(QUESTION, papers, 1_000_000);
  assert(read.length > 3 && notRead.length > 0);
  assert.equal(ids([...read, ...notRead]), ids(papers));
  assert(textTokens <= FOR_TEXTS && textTokens + tokens(promptFor("", [papers[0]!])) > FOR_TEXTS, "it uses the space that it has");
  assert(textTokens >= tokens(promptFor("", read)) * 0.9, "it counts the documents");
});

const papersOfMia = async (documents: Document[], reply: unknown) => {
  const envelope = new Envelope(1000, () => {}), seen: string[] = [], limit = new DailyLimit();
  const result = await createBrief({ library: libraryOf(documents), limit, window: 4_000, today: () => "2026-12-30", askModel: async (_, given) => (seen.push(ids(given)), reply) }, envelope, people[0]!, QUESTION);
  envelope.end("test");
  return { result, seen, planned: envelope.plannedTokens, texts: envelope.textTokens };
};

test("TODO 3: the record shows how much of the prompt the documents take", async () => {
  const none = { points: [], missing: [] }, few = await papersOfMia([paper("A")], none), more = await papersOfMia([paper("A"), paper("B")], none);
  assert(few.texts! > 0 && few.texts! < few.planned!);
  assert.equal(more.texts! - few.texts!, more.planned! - few.planned!, "only the documents are different");
});

test("the page says which documents nobody read", async () => {
  const documents = [paper("A"), paper("LONG", 5000)];
  const nothing = await papersOfMia(documents, { points: [], missing: ["a return policy"] });
  assert.deepEqual(nothing.seen, ["A"]);
  assert(nothing.result.status === "nothing found");
  assert.deepEqual(nothing.result.notRead, ["Paper LONG"]);
  const done = await papersOfMia(documents, { points: [{ claim: "Lamps", document: "A", quote: "lamp lamp" }], missing: [] });
  assert(done.result.status === "done");
  assert.deepEqual(done.result.notRead, ["Paper LONG"]);
  assert(done.planned! > 0);
});

test("when no document fits, no model is asked", async () => {
  const { result, seen } = await papersOfMia([paper("LONG", 5000)], null);
  assert.deepEqual(result, { status: "refused", reason: "too long", notRead: ["Paper LONG"] });
  assert.deepEqual(seen, []);
});

test("the estimate is higher than the counts that we measured", () => {
  // from data/tokens.json: Claude Haiku 5.5 and Sonnet 5 count the same
  assert(tokens("💡📦🚚😡🔁💔🪔🧾".repeat(12)) >= 241);
  assert(tokens("Kasım ayında yirmi iki lamba geri geldi. Dokuzunun başlığı çatlamıştı, yedisi çok uzundu, altısı yanlış üründü. Lamba hasarsızsa kargo ücretini alıcı öder. ".repeat(4)) >= 354);
});
