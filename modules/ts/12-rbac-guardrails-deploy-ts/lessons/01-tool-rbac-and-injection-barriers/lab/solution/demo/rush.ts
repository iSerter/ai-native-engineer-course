/**
 * Monday, nine o'clock: 40 people ask at the same moment, and the provider lets us send ten requests, and then ten more in every second.
 * The provider is a small server in this process. The calls go through callModel(), as in Atlas.  npm run rush
 */
import { once } from "node:events";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { callModel } from "../src/llm/call.ts";
import type { Route, Task } from "../src/llm/types.ts";

const PEOPLE = 40, AT_ONCE = 10, PER_SECOND = 10;
const REPLY = JSON.stringify({ content: [{ type: "text", text: "{}" }], stop_reason: "end_turn", usage: { input_tokens: 1000, output_tokens: 200 } });

/** Like a real limit, it fills up again all the time, and not once in a minute. */
async function limited(headers: http.OutgoingHttpHeaders) {
  let left = AT_ONCE, filled = performance.now(), refused = 0;
  const server = http.createServer((request, response) => {
    request.resume();
    const now = performance.now();
    left = Math.min(AT_ONCE, left + ((now - filled) / 1000) * PER_SECOND);
    filled = now;
    if (left >= 1) { left--; setTimeout(() => response.end(REPLY), 300); }
    else { refused++; response.writeHead(429, headers).end("{}"); }
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, refusals: () => refused, close: () => { server.closeAllConnections(); server.close(); } };
}

async function rush(headers: http.OutgoingHttpHeaders) {
  const server = await limited(headers), started = performance.now();
  const route: Route = { provider: "anthropic", model: "small", tier: "small", window: 8192, url: server.url, key: "none", timeoutMs: 5000 };
  const task: Task = { instructions: "", input: "", schema: {}, maxOutput: 200, repair: "", timeMs: 8_500, check: () => [] };
  const waits = await Promise.all(Array.from({ length: PEOPLE }, () => callModel([route], task, new AbortController().signal, () => {}).then(() => performance.now() - started, () => null)));
  server.close();
  const answered = waits.filter((one) => one !== null);
  return { answered: answered.length, refused: server.refusals(), last: Math.max(...answered) };
}

const show = (name: string, { answered, refused, last }: Awaited<ReturnType<typeof rush>>) =>
  console.log(`${name.padEnd(36)}${String(answered).padStart(2)} of ${PEOPLE} answered   ${String(refused).padStart(3)} refusals   the last answer after ${(last / 1000).toFixed(1)} s`);

console.log(`${PEOPLE} questions at the same moment. The provider takes ${AT_ONCE} at once, and ${PER_SECOND} more in every second.\n`);
show("nobody waits", await rush({ "x-should-retry": "false" })); // then callModel() never waits
const { random } = Math;
Math.random = () => 0;
show("everybody waits exactly 1 second", await rush({ "retry-after": "1" }));
Math.random = random;
show("everybody waits 1 second, and a bit", await rush({ "retry-after": "1" }));
