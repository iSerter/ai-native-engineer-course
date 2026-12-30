/** Kills a process in the middle of a report, starts it again, and counts the model calls. Run: npm run kill */
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const CALLS = 6; // a plan, three parts, a draft and a critique. Without a crash, a report needs these.
const all = mkdtempSync(join(tmpdir(), "atlas-kill-"));
const live = async (folder: string, killAfter: number) => once(spawn(process.execPath, [fileURLToPath(new URL("one-report.ts", import.meta.url)), folder, String(killAfter)], { stdio: ["ignore", "ignore", "inherit"] }), "exit");
async function attempt(killAfter: number) {
  const folder = join(all, String(killAfter));
  await live(folder, killAfter);
  await live(folder, 0);
  const lines = readFileSync(`${folder}.log`, "utf8").trim().split("\n"), calls = lines.filter((line) => line.startsWith("call ")).length;
  return `${killAfter} of ${CALLS} replies        ${String(calls).padStart(2)} calls     ${lines.includes("continued") ? "the report was continued" : "the report was lost, so Mia asked again"}`;
}
console.log("Killed after       Paid for     After the restart");
try {
  for (const pair of [[1, 2], [3, 4], [5]]) for (const line of await Promise.all(pair.map(attempt))) console.log(line); // two at a time, for the memory
} finally {
  rmSync(all, { recursive: true, force: true });
}
