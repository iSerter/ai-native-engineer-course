#!/usr/bin/env node
/**
 * Who gets the new prompt, and how soon would we see that it is bad? Run: node data/rollout.mjs (no model needed)
 */
import { createHash } from "node:crypto";

/** A number from 0 to 99. The same customer always gets the same one for this rollout. */
export const place = (rollout, customer) => createHash("sha256").update(`${rollout}:${customer}`).digest().readUInt32BE() % 100;
export const version_for = (customer, { rollout, percent, now, next }) => (place(rollout, customer) < percent ? next : now);

if (process.argv[1] === import.meta.filename) {
  const customers = Array.from({ length: 2000 }, (_, i) => i + 1), config = { rollout: "prompt-13", now: 12, next: 13 };
  const on_new = (percent, rollout = config.rollout) => customers.filter((id) => version_for(id, { ...config, rollout, percent }) === 13);
  for (const percent of [0, 5, 25, 100]) console.log(`${String(percent).padStart(3)}%: ${on_new(percent).length} of 2,000 customers get version 13`);
  const five = on_new(5), later = new Set(on_new(25));
  console.log(`Everyone in the first 5% is still in at 25%: ${five.every((id) => later.has(id))}`);
  const next_time = new Set(on_new(5, "prompt-14"));
  console.log(`In the first 5% of the next rollout again: ${five.filter((id) => next_time.has(id)).length} of ${five.length}`);

  const checks = {
    "nobody at 0%": on_new(0).length === 0,
    "everybody at 100%": on_new(100).length === 2000,
    "about 5% at 5%": Math.abs(on_new(5).length - 100) < 40,
    "the same people when we ask again": on_new(5).join() === five.join(),
    "nobody drops out from 5% to 25%": five.every((id) => later.has(id)),
    "mostly other people next time": five.filter((id) => next_time.has(id)).length < 20,
  };
  for (const [name, ok] of Object.entries(checks)) { console.log(`${ok ? "✓" : "✗"} ${name}`); if (!ok) process.exitCode = 1; }

  console.log("\nChance to see at least one bad answer among the first n:");
  for (const [name, rate] of [["1 in 10 answers is bad", 0.1], ["1 in 100", 0.01], ["1 in 1,000", 0.001]])
    console.log(`  ${name.padEnd(24)}${[20, 100, 500].map((n) => `n=${n}: ${Math.round((1 - (1 - rate) ** n) * 100)}%`).join("   ")}`);
}
