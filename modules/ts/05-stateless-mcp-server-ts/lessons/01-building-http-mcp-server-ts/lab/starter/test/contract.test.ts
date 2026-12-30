import assert from "node:assert/strict";
import { test } from "node:test";
import * as z from "zod";
import { readReply } from "../src/contract.ts";
import { INSTRUCTIONS, MAX_OUTPUT, REPAIR, SCHEMA, VERSION, versionOf } from "../src/model.ts";
import { schemaFor } from "../src/schema.ts";

const good = { claim: "Late parcels are common", document: "D1", quote: "41 of 180 messages" };
const many = <T>(count: number, one: T): T[] => Array.from({ length: count }, () => one);
const sent = (schema: object) => schema as any;

test("a reply that keeps every rule fits the contract", () => {
  assert.deepEqual(readReply({ points: [good], missing: ["the price"] }), { points: [good], missing: ["the price"] });
  assert.deepEqual(readReply({ points: [], missing: [] }), { points: [], missing: [] });
  assert.equal(readReply({ points: many(4, good), missing: many(3, "a price") })?.points.length, 4);
  assert.deepEqual(readReply({ points: [{ ...good, sure: true }], missing: [] })?.points, [good], "what we didn't ask for is left out");
});

test("a reply that breaks a rule doesn't", () => {
  const bad: [string, unknown][] = [
    ["no object", "sorry"], ["nothing in it", {}], ["no list", { points: "none", missing: [] }], ["a number as quote", { points: [{ ...good, quote: 7 }], missing: [] }],
    ["a claim of 13 words", { points: [{ ...good, claim: "one two three four five six seven eight nine ten eleven twelve thirteen" }], missing: [] }], ["an empty claim", { points: [{ ...good, claim: "  " }], missing: [] }], ["an empty document", { points: [{ ...good, document: " " }], missing: [] }],
    ["a quote with one word", { points: [{ ...good, quote: "messages." }], missing: [] }], ["one word and a dash", { points: [{ ...good, quote: "messages -" }], missing: [] }], ["an empty missing item", { points: [], missing: [" "] }],
    ["five points", { points: many(5, good), missing: [] }], ["four missing items", { points: [], missing: many(4, "a price") }],
  ];
  for (const [what, reply] of bad) assert.equal(readReply(reply), null, what);
});

test("each field tells the model what belongs in it", () => {
  const { points, missing } = sent(SCHEMA).properties;
  const about: { [field: string]: RegExp } = { points: /question/, missing: /don't say/, claim: /sentence/, document: /ID/, quote: /exact/ };
  const fields: { [field: string]: any } = { points, missing, ...points.items.properties };
  for (const [name, words] of Object.entries(about)) assert.match(fields[name].description ?? "", words, name);
});

test("rules that a provider rejects are said in words", () => {
  const schema = sent(schemaFor(z.object({ list: z.array(z.string()).min(2).max(4).describe("the best ones"), share: z.number().min(0).max(1), price: z.number().gt(0).multipleOf(5) }))).properties;
  assert.deepEqual(Object.keys(schema.list).sort(), ["description", "items", "type"]);
  assert.equal(schema.list.description, "the best ones; at least 2 items; at most 4 items");
  assert.deepEqual(Object.keys(schema.share).sort(), ["description", "type"]);
  assert.equal(schema.share.description, "at least 0; at most 1");
  assert.equal(schema.price.description, "more than 0; a multiple of 5");
});

test("a rule of our own is said in words too, wherever it stands", () => {
  const short = (text: string) => text.length < 9, even = (text: string) => text.length % 2 === 0;
  for (const code of [z.string().describe("a code").refine(short, "fewer than 9 letters").refine(even, "an even number of letters"), z.string().refine(short, "fewer than 9 letters").describe("a code").refine(even, "an even number of letters")]) {
    const { description } = sent(schemaFor(z.object({ code }))).properties.code;
    for (const part of ["a code", "fewer than 9 letters", "an even number of letters"]) assert.equal(description.split(part).length, 2, `"${part}" once in "${description}"`);
  }
});

test("a rule without words is an error, not a secret", () => {
  assert.throws(() => schemaFor(z.object({ code: z.string().refine((text) => text.length < 9) })), /code.*no message/);
});

test("what we haven't looked up is an error, not a surprise", () => {
  const list = z.array(z.string()).max(3), odd: { [what: string]: z.ZodType } = {
    optional: list.optional().describe("a list"), default: list.default([]).describe("a list"), pipe: z.string().max(5).transform(Number).pipe(z.number()), record: z.record(z.string(), z.string()),
    oneOf: z.discriminatedUnion("kind", [z.object({ kind: z.literal("a") }), z.object({ kind: z.literal("b") })]), format: z.iso.date(), "open objects": z.object({ a: z.string() }).catchall(z.string()), lazy: z.lazy(() => list),
  };
  for (const [what, part] of Object.entries(odd)) assert.throws(() => schemaFor(z.object({ part })), /part/, what);
  const tree: z.ZodObject = z.object({ name: z.string(), get children() { return z.array(tree); } });
  assert.throws(() => schemaFor(z.object({ tree })), /contains itself/);
  assert.doesNotThrow(() => schemaFor(z.object({ a: list.nullable(), b: z.union([z.string(), z.boolean()]), c: z.object({ d: z.literal("x") }) })));
});

test("what every provider accepts stays as it is", () => {
  assert.deepEqual(schemaFor(z.object({ kind: z.enum(["a", "b"]), name: z.string().describe("a name") })), {
    type: "object", required: ["kind", "name"], additionalProperties: false,
    properties: { kind: { type: "string", enum: ["a", "b"] }, name: { type: "string", description: "a name" } },
  });
});

test("the schema of a brief has all of its rules", () => {
  const { points, missing } = sent(SCHEMA).properties;
  assert.match(points.description, /at most 4 items/);
  assert.match(missing.description, /at most 3 items/);
  assert.match(points.items.properties.quote.description, /two words/);
  assert.doesNotMatch(JSON.stringify(SCHEMA), /"(\$schema|minItems|maxItems|minimum|maximum)"/);
});

test("a new version for every change that shapes a reply", () => {
  const release = { instructions: INSTRUCTIONS, repair: REPAIR, schema: SCHEMA, maxOutput: MAX_OUTPUT };
  assert.match(VERSION, /^[0-9a-f]{8}$/);
  assert.equal(versionOf(release), VERSION);
  assert.equal(versionOf(structuredClone(release)), VERSION, "the same content gives the same version");
  const others = [{ ...release, instructions: `${INSTRUCTIONS} Be brief.` }, { ...release, schema: JSON.parse(JSON.stringify(SCHEMA).replace("at most 4", "at most 5").replace("two words", "three words")) }, { ...release, repair: "Wrong:" }, { ...release, maxOutput: 900 }].map(versionOf);
  assert.equal(new Set([VERSION, ...others]).size, 5);
});
