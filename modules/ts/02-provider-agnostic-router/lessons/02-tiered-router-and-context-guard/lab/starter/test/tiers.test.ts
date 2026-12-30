import assert from "node:assert/strict";
import { test } from "node:test";
import { documents } from "../src/data.ts";
import { nextRoute, type Tried } from "../src/llm/next.ts";
import { routesFrom } from "../src/llm/routes.ts";
import { goodEnough } from "../src/rules.ts";

const good = { claim: "Late parcels are common", document: "D1", quote: "41 of 180 messages" };
const says = (...points: unknown[]) => goodEnough({ points, missing: [] }, documents);

test("TODO 3: a reply with a real quote is good enough, also if another point is wrong", () => {
  assert.equal(says(good), true);
  assert.equal(says({ ...good, quote: "120 of 180 messages" }, good), true);
  assert.equal(says({ ...good, quote: "41 OF 180  Messages" }), true, "the same words, as in rule 4");
});

test("TODO 3: a reply that finds nothing is good enough", () => {
  assert.equal(goodEnough({ points: [], missing: ["the price"] }, documents), true);
});

test("TODO 3: a larger model should try when the shape is wrong or no point holds", () => {
  for (const reply of [null, "sorry", {}, { points: [good] }, { points: [{ id: "x" }], missing: [] }]) assert.equal(goodEnough(reply, documents), false, JSON.stringify(reply));
  assert.equal(says({ ...good, quote: "120 of 180 messages" }, { ...good, document: "D2" }), false);
  assert.equal(says({ ...good, claim: "[D1]" }), false, "a claim that is only a source says nothing");
});

const all = routesFrom({ ANTHROPIC_API_KEY: "a", OPENAI_API_KEY: "b" }), [haiku, sonnet, luna, sol] = all;
const next = (routes: typeof all, ...tried: [typeof haiku, string][]) => nextRoute(routes, tried.map(([route, result]): Tried => ({ route: route!, result })));

test("TODO 4: a small model is asked first", () => {
  assert.equal(next(all), haiku);
  assert.equal(next([sonnet!, sol!, luna!]), luna);
  assert.equal(next([]), null);
});

test("TODO 4: a problem with the provider goes to the same tier of another provider", () => {
  for (const result of ["http 529", "http 401", "no credit", "no connection", "timeout"]) {
    assert.equal(next(all, [haiku, result]), luna, result);
    assert.equal(next([haiku!, sonnet!], [haiku, result]), null, "a large model of the same provider wouldn't help");
    assert.equal(next(all, [sonnet, result]), sol, result);
    assert.equal(next([haiku!, { ...haiku!, model: "another-small-one" }, luna!], [haiku, result]), luna, "another model of the same provider wouldn't help either");
  }
});

test("TODO 4: a problem with the reply goes to a large model", () => {
  for (const result of ["rejected", "cut off", "declined", "unusable"]) {
    assert.equal(next(all, [haiku, result]), sonnet, result);
    assert.equal(next([haiku!, luna!], [haiku, result]), null, "another small model isn't better");
    assert.equal(next(all, [haiku, "http 529"], [luna, result])?.tier, "large");
  }
});

test("TODO 4: a route is asked only once", () => {
  assert.equal(next([haiku!, sonnet!], [haiku, "rejected"], [sonnet, "rejected"]), null);
  assert.equal(next([haiku!, luna!], [haiku, "timeout"], [luna, "timeout"]), null);
});
