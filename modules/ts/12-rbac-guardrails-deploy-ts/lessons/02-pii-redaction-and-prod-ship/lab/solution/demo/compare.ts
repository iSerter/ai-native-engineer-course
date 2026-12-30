/**
 * Compares the old and the new prompt in the records of Atlas.  npm start | tee atlas.log   and later   npm run compare < atlas.log
 * It counts what code can see. If the new briefs are really better, only a judge or a person can say.
 */
import { createInterface } from "node:readline";
import type { RequestRecord } from "../src/envelope.ts";
import { CURRENT, NEXT } from "../src/model.ts";

/** Everything else counts as failed, also an ending that we don't know yet. */
const FINE = new Set(["done", "nothing found", "too long", "daily limit", "cancelled"]);
const records: RequestRecord[] = [];
for await (const line of createInterface({ input: process.stdin })) {
  try { if (line.startsWith("{")) records.push(JSON.parse(line)); } catch { /* the last line can be cut off */ }
}
console.log("prompt    version    briefs   failed   half of them within");
for (const [name, { version }] of Object.entries({ current: CURRENT, next: NEXT })) {
  const mine = records.filter((one) => one.version === version), failed = mine.filter((one) => !FINE.has(one.outcome)).length;
  const asked = mine.filter((one) => "model" in one.ms).map((one) => one.total_ms).sort((a, b) => a - b); // an answer from the cache says nothing about the prompt
  console.log(`${name.padEnd(9)} ${version}   ${String(mine.length).padStart(6)}   ${String(failed).padStart(6)}   ${asked.length ? `${asked[Math.floor((asked.length - 1) / 2)]} ms` : "-"}`);
}
