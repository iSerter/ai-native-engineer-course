import assert from "node:assert/strict";
import { test } from "node:test";
import { eventOf, eventsIn } from "../src/events.ts";

/** A stream that arrives in exactly these pieces. */
const streamOf = (...pieces: (string | Uint8Array)[]) => new ReadableStream<Uint8Array>({
  start(out) {
    for (const piece of pieces) out.enqueue(typeof piece === "string" ? new TextEncoder().encode(piece) : piece);
    out.close();
  },
});
async function read(stream: ReadableStream<Uint8Array>) {
  const all = [];
  for await (const event of eventsIn(stream)) all.push(event);
  return all;
}

const events = [{ n: 1, text: "Größe: 22 lamps 🛋️" }, { n: 2, text: "a\nline and \"data: {\"" }, { n: 3, text: "" }];
const bytes = new TextEncoder().encode(events.map(eventOf).join(""));

test("whole events arrive one after the other", async () => {
  assert.deepEqual(await read(streamOf(...events.map(eventOf))), events);
});
test("TODO 1: several events in one piece are several events", async () => {
  assert.deepEqual(await read(streamOf(bytes)), events);
});
test("TODO 1: it doesn't matter where the network cuts, even inside of a letter", async () => {
  for (let size = 1; size < bytes.length; size++) {
    const pieces = [];
    for (let at = 0; at < bytes.length; at += size) pieces.push(bytes.slice(at, at + size));
    assert.deepEqual(await read(streamOf(...pieces)), events, `${size} bytes at a time`);
  }
});
test("TODO 1: an event is there as soon as its line is complete", async () => {
  let push!: (text: string) => void;
  const events = eventsIn(new ReadableStream({ start(out) { push = (text) => out.enqueue(new TextEncoder().encode(text)); } }));
  push('data: {"n": 1}\nda');
  assert.deepEqual((await events.next()).value, { n: 1 });
  push('ta: {"n": 2}\n');
  assert.deepEqual((await events.next()).value, { n: 2 });
  await events.return(undefined);
});
test("TODO 1: names, comments and empty lines are no data, and Windows line ends are fine", async () => {
  assert.deepEqual(await read(streamOf('event: ping\r\ndata: {"n": 1}\r\n\r\n: still here\n\ndata:{"n": 2}\n\ndata: [DONE]\n\n')), [{ n: 1 }, { n: 2 }]);
});
test("TODO 1: Ollama writes no \"data:\"", async () => {
  assert.deepEqual(await read(streamOf('{"n": 1}\n{"n"', ': 2}\n')), [{ n: 1 }, { n: 2 }]);
});
test("TODO 1: an event that never arrived completely is left out", async () => {
  assert.deepEqual(await read(streamOf('data: {"n": 1}\n\ndata: {"n": 2, "te')), [{ n: 1 }]);
});
test("who stops reading closes the stream", async () => {
  let closed = false;
  const stream = new ReadableStream<Uint8Array>({ pull: (out) => out.enqueue(new TextEncoder().encode('data: {"n": 1}\n\n')), cancel() { closed = true; } });
  for await (const _ of eventsIn(stream)) break;
  assert(closed);
});
