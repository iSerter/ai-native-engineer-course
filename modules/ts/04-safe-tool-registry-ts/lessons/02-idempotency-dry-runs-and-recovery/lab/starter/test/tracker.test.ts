import assert from "node:assert/strict";
import { once } from "node:events";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, test } from "node:test";
import { NoAnswer, trackerAt } from "../src/tracker.ts";
import { trackerService } from "../src/tracker-service.ts";

const stops: (() => void)[] = [];
after(() => stops.forEach((stop) => stop()));
async function listen(server: http.Server) {
  await once(server.listen(0, "127.0.0.1"), "listening");
  stops.push(() => { server.closeAllConnections(); server.close(); });
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}
async function real(loseAnswers = 0) {
  const service = trackerService({ loseAnswers });
  return { ...service, tracker: trackerAt(await listen(service.server), 80) };
}
/** A server that answers with these codes, one after the other. */
async function answers(...codes: number[]) {
  const keys: unknown[] = [];
  const url = await listen(http.createServer((request, response) => { keys.push(request.headers["idempotency-key"]); request.resume(); response.writeHead(codes[keys.length - 1] ?? codes.at(-1)!, { "content-type": "application/json" }).end('{"id":"AT-9"}'); }));
  return { keys, tracker: trackerAt(url, 80) };
}
const task = { team: "support", title: "Call the carrier", because: "a quote" };
/** The signal of our own request. It ends after a second, so that a test can fail but not hang. */
const go = () => AbortSignal.timeout(1000);

test("it lists the tasks of one team and creates new ones", async () => {
  const { tracker } = await real();
  assert.equal((await tracker.list("support", go())).length, 2);
  assert.deepEqual(await tracker.list("management", go()), []);
  assert.equal(await tracker.create(task, "a", go()), "AT-3");
  assert.equal((await tracker.list("support", go())).at(-1), task.title);
});

test("TODO 2: if the answer gets lost, it asks again and there is still one task", async () => {
  const { tracker, tasks } = await real(1);
  assert.equal(await tracker.create(task, "a", go()), "AT-3");
  assert.equal(tasks.length, 3);
});

test("TODO 2: after two lost answers it gives up, and says that it doesn't know", async () => {
  const { tracker, keys } = await answers(503), started = performance.now();
  await assert.rejects(tracker.create(task, "a", go()), NoAnswer);
  assert.equal(keys.length, 2);
  assert(performance.now() - started > 80, "it waits a little before it asks again");
  const silent = await listen(http.createServer(() => {}));
  await assert.rejects(trackerAt(silent, 80).list("support", go()), NoAnswer);
  assert(performance.now() - started < 1500);
  await assert.rejects(trackerAt("http://127.0.0.1:1", 80).list("support", go()), NoAnswer);
});

test("TODO 2: every try has the same key, and it tries again only if that can help", async () => {
  for (const code of [409, 429, 500, 503]) {
    const { tracker, keys } = await answers(code, 200);
    assert.equal(await tracker.create(task, "the-key", go()), "AT-9", String(code));
    assert.deepEqual(keys, ["the-key", "the-key"]);
  }
  for (const code of [400, 401, 422]) {
    const { tracker, keys } = await answers(code, 200);
    await assert.rejects(tracker.create(task, "a", go()), (error) => !(error instanceof NoAnswer) && String(error).includes(String(code)));
    assert.equal(keys.length, 1);
  }
});

test("TODO 2: an answer that we can't read is no answer", async () => {
  for (const [body, ends] of [["<h1>Hello</h1>", true], ["", true], ['{"id":7}', true], ['{"id":', false]] as const) {
    let asked = 0;
    const url = await listen(http.createServer((request, response) => {
      request.resume();
      if (asked++ > 0) return void response.end('{"id":"AT-9"}');
      response.write(body || " ");
      if (ends) response.end();
    }));
    assert.equal(await trackerAt(url, 80).create(task, "a", go()), "AT-9", body);
    assert.equal(asked, 2);
  }
});

test("TODO 2: it stops when our own request has ended", async () => {
  let asked = 0;
  const url = await listen(http.createServer(() => void asked++)), end = new AbortController();
  const started = performance.now(), work = trackerAt(url, 400).create(task, "a", end.signal);
  setTimeout(() => end.abort(new Error("too late")), 100);
  await assert.rejects(work, /too late/);
  assert(performance.now() - started < 300, "it doesn't wait for the time limit");
  await new Promise((next) => setTimeout(next, 250));
  assert.equal(asked, 1);
});
