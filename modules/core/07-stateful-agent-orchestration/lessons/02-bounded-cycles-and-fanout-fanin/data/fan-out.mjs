#!/usr/bin/env node
/**
 * Reads the 80 messages one after another, all at once, and with ten workers.
 * Run: node data/fan-out.mjs (about 50 seconds, nothing to install, no model needed)
 *
 * The provider is a stand-in inside this file. It answers after 600 ms with the saved replies of module 2,
 * and refuses calls that come too fast. Its limit is 1,000 requests a minute, enforced for each second.
 */
import { setTimeout as sleep } from "node:timers/promises";
import { chain, count_by } from "../../01-choosing-the-right-abstraction/data/designs.mjs";
import { readings, returns } from "../../01-choosing-the-right-abstraction/data/returns.mjs";

const ANSWER_MS = 600;
const PER_SECOND = 1000 / 60;

/** A provider with its own limit. `slow` holds the ids of calls that never come back. */
export function provider({ slow = new Set() } = {}) {
  let tokens = PER_SECOND;
  let last = performance.now();
  const stats = { calls: 0, refused: 0 };
  async function read_message({ id }, signal) {
    stats.calls++;
    const now = performance.now();
    tokens = Math.min(PER_SECOND, tokens + ((now - last) / 1000) * PER_SECOND);
    last = now;
    if (tokens < 1) {
      stats.refused++;
      throw Object.assign(new Error("429 Too Many Requests"), { status: 429, retry_after_ms: 1000 });
    }
    tokens--;
    await sleep(slow.has(id) ? 60_000 : ANSWER_MS, undefined, { signal });
    return readings.find((r) => r.id === id).reason;
  }
  return { read_message, stats };
}

/** One message: a second for each try, two tries, then "none". It never throws. */
async function read_safely(read_message, row, deadline) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    const left = deadline - performance.now();
    if (left <= 0) break;
    try {
      return await read_message(row, AbortSignal.timeout(Math.min(1000, Math.ceil(left))));
    } catch (error) {
      if (attempt === 1 && error.status === 429) await sleep(Math.min(error.retry_after_ms, Math.max(0, deadline - performance.now())));
    }
  }
  return "none";
}

/** Fan-out: ten workers share one list. Fan-in: wait for all of them, then look at what is missing. */
export async function read_all(rows, read_message, { workers = 10, deadline_ms = 15_000, may_miss = 0.05 } = {}) {
  const deadline = performance.now() + deadline_ms;
  const found = new Map(); // by id, because the answers come back in any order
  let next = 0;
  async function worker() {
    while (next < rows.length) {
      const row = rows[next++];
      found.set(row.id, await read_safely(read_message, row, deadline));
    }
  }
  await Promise.all(Array.from({ length: workers }, worker));
  const missing = rows.filter(({ id }) => found.get(id) === "none").map(({ id }) => id);
  if (missing.length > rows.length * may_miss) throw new Error(`only ${rows.length - missing.length} of ${rows.length} were read`);
  return { rows: rows.map((row) => ({ ...row, reason: found.get(row.id) })), missing };
}

const both = (c) => (c ? c["RTM-1"] + c["RTM-2"] : 0);
const damaged = (counts) => `${both(counts.damaged?.November)} -> ${both(counts.damaged?.December)}`;
async function timed(run) {
  const start = performance.now();
  const result = await run();
  return { result, seconds: ((performance.now() - start) / 1000).toFixed(1) };
}

async function one_by_one() {
  const { read_message } = provider();
  const { result, seconds } = await timed(async () => {
    const rows = [];
    for (const row of returns) rows.push({ ...row, reason: await read_message(row) });
    return rows;
  });
  return `one after another: ${seconds} s, ${result.length} replies, damaged ${damaged(count_by(result))}`;
}

/** Starts every call at the same moment, and quietly drops the ones that fail. */
async function all_at_once() {
  const { read_message, stats } = provider();
  const { result, seconds } = await timed(async () => {
    const settled = await Promise.allSettled(returns.map(async (row) => ({ ...row, reason: await read_message(row) })));
    return settled.filter((r) => r.status === "fulfilled").map((r) => r.value);
  });
  return `all at once: ${seconds} s, ${result.length} replies, ${stats.refused} refused, damaged ${damaged(count_by(result))}`;
}

async function ten_workers() {
  const { read_message, stats } = provider();
  const { result, seconds } = await timed(() => read_all(returns, read_message));
  const same = JSON.stringify(count_by(result.rows)) === JSON.stringify(chain());
  return `ten workers: ${seconds} s, ${result.rows.length - result.missing.length} of ${result.rows.length} read, ${stats.calls} calls, ${stats.refused} refused, ` +
    `damaged ${damaged(count_by(result.rows))}, not read: ${result.missing.join(", ")}\n  the same counts as in lesson 1: ${same}`;
}

async function six_hang() {
  const { read_message } = provider({ slow: new Set([305, 312, 320, 341, 355, 370]) });
  const { result, seconds } = await timed(() => read_all(returns, read_message).catch((error) => error.message));
  return `ten workers, and six calls that never come back: ${seconds} s, stopped: ${result}`;
}

if (process.argv[1] === import.meta.filename) {
  const lines = await Promise.all([one_by_one(), all_at_once(), ten_workers(), six_hang()]);
  console.log(lines.join("\n"));
}
