import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getEventListeners } from "node:events";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { createBrief } from "../src/brief.ts";
import { people } from "../src/data.ts";
import { libraryOf } from "../src/library.ts";
import { seedDocuments } from "../src/seed.ts";
import { Envelope, type RequestRecord } from "../src/envelope.ts";
import { savedModel, slowly } from "../src/models.ts";
import { DailyLimit } from "../src/rules.ts";

function open(deadlineMs = 1000) {
  const records: RequestRecord[] = [];
  return { envelope: new Envelope(deadlineMs, (record) => records.push(record)), records };
}
const never = new Promise<never>(() => {});
/** A test must not hang when the code does. */
const soon = <T>(work: Promise<T>) => Promise.race([work, sleep(500).then(() => assert.fail("still waiting after half a second"))]);

test("at the deadline, the request is stopped as too late", async () => {
  const { envelope } = open(40);
  assert.equal(envelope.stopped, null);
  await sleep(80);
  assert.equal(envelope.stopped, "too late");
  assert.equal(envelope.signal.aborted, true);
  envelope.end("test");

  const { envelope: other } = open(100);
  await sleep(60);
  other.enter("context");
  await sleep(60);
  assert.equal(other.stopped, "too late", "a new stage doesn't get a new deadline");
  other.end("test");
});

test("waiting ends when the request is stopped, even if the work goes on", async () => {
  const { envelope } = open();
  assert.equal(await envelope.wait(Promise.resolve(7)), 7);
  await assert.rejects(envelope.wait(Promise.reject(new Error("no connection"))), /no connection/);
  assert.equal(getEventListeners(envelope.signal, "abort").length, 0, "no listener is left behind");
  setTimeout(() => envelope.stop("cancelled"), 20);
  await assert.rejects(soon(envelope.wait(never)), /cancelled/);
  await assert.rejects(soon(envelope.wait(never)), /cancelled/, "also if it was stopped before");
  envelope.end("test");
});

test("a request has one ending, and then its clock stands still", async () => {
  const { envelope, records } = open(40);
  envelope.end("done");
  envelope.end("too late");
  assert.deepEqual(records.map((one) => one.outcome), ["done"]);
  await sleep(80);
  assert.equal(envelope.stopped, null);
});

test("the record says how long each stage took", async () => {
  const { envelope, records } = open();
  const { replies } = JSON.parse(readFileSync(new URL("../replies/briefs.json", import.meta.url), "utf8")), found = replies.find((one: any) => /back/.test(one.question)).documents;
  const deps = { library: libraryOf(found.map((id: string) => seedDocuments().find((one) => one.id === id))), limit: new DailyLimit(), askModel: slowly(savedModel(), 50), window: 20_000, today: () => "2026-12-30" };
  await createBrief(deps, envelope, people[0]!, "Why do customers send lamps back?");
  envelope.end("done");
  assert.deepEqual(Object.keys(records[0]!.ms), ["input", "context", "model", "validation"]);
  assert(records[0]!.ms.model! >= 45 && records[0]!.ms.context! < 45);
  assert.equal(records[0]!.stage, "validation");
});
