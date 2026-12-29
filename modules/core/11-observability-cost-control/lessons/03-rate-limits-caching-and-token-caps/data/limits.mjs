#!/usr/bin/env node
/**
 * Two small experiments: 400 waiting messages against a provider's limit, and a token limit against the recorded runs.
 * Run: node data/limits.mjs (instant, nothing to install, no model needed)
 *
 * The first one is a simulation, not a measurement. The provider allows 4,000 requests a minute, refilled evenly, and
 * no more than one second's worth at once. It tells everyone it refuses to wait one second. Each customer gets 4 tries.
 * We repeat it 20 times with other random numbers.
 */
import { requests, tokens_in } from "../../01-opentelemetry-genai-conventions/data/trace.mjs";

const PER_SECOND = 4000 / 60, TRIES = 4;
const random = (seed) => () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;

export const ways = {
  "everyone waits 1 s": { wait: () => 1000 },
  "1 s, plus a random part": { wait: (tries, rnd) => 1000 + rnd() * 1000 * 2 ** (tries - 1) },
  "a queue, 60 a second": { wait: () => 1000, start: (i) => (i * 1000) / 60 },
};

export function burst({ wait, start }, seed, customers = 400) {
  const rnd = random(seed), waiting = Array.from({ length: customers }, (_, i) => ({ at: start ? start(i) : rnd() * 200, tries: 1 })), calls = [];
  let room = PER_SECOND, before = 0, without_answer = 0;
  while (waiting.length) {
    waiting.sort((a, b) => a.at - b.at);
    const { at, tries } = waiting.shift();
    room = Math.min(PER_SECOND, room + ((at - before) / 1000) * PER_SECOND);
    before = at;
    const ok = room >= 1;
    calls.push({ at, ok });
    if (ok) room--;
    else if (tries === TRIES) without_answer++;
    else waiting.push({ at: at + wait(tries, rnd), tries: tries + 1 });
  }
  return { calls, refused: calls.filter((call) => !call.ok).length, without_answer, last_answer: calls.findLast((call) => call.ok).at };
}

/** Our own limit for one request. Before each call: would this one take it over the limit? The prompt's size is known. */
export function capped(request, limit) {
  let used = 0;
  for (const [i, step] of request.steps.entries()) {
    if (used + tokens_in(step) > limit) return { calls: i, used, stopped: true };
    used += tokens_in(step);
  }
  return { calls: request.steps.length, used, stopped: false };
}

if (process.argv[1] === import.meta.filename) {
  console.log("400 messages at once, middle of 20 simulations (lowest to highest)");
  for (const [name, way] of Object.entries(ways)) {
    const all = Array.from({ length: 20 }, (_, i) => burst(way, i + 1));
    const show = (key, unit = 1) => { const list = all.map((one) => one[key] / unit).toSorted((a, b) => a - b), f = (x) => (unit === 1 ? Math.round(x) : x.toFixed(1)); return `${f((list[9] + list[10]) / 2)} (${f(list[0])} to ${f(list[19])})`; };
    console.log(`  ${name.padEnd(24)} refused ${show("refused")}, without an answer ${show("without_answer")}, last answer after ${show("last_answer", 1000)} s`);
  }
  const LIMIT = 20000;
  console.log(`\nAt most ${LIMIT.toLocaleString("en-US")} input tokens for one request`);
  for (const version of ["before", "after"]) {
    const list = requests.filter((one) => one.version === version), hit = list.filter((one) => capped(one, LIMIT).stopped);
    console.log(`  ${version}: ${hit.length} of ${list.length} runs stopped${hit.length ? `, customers ${[...new Set(hit.map((one) => one.customer))]}, after ${[...new Set(hit.map((one) => `${capped(one, LIMIT).calls} calls and ${capped(one, LIMIT).used.toLocaleString("en-US")} tokens`))].join(" / ")}` : `, the largest used ${Math.max(...list.map((one) => capped(one, LIMIT).used)).toLocaleString("en-US")}`}`);
  }
}
