#!/usr/bin/env node
/** Makes the numbers of the tutorial from the recorded runs. Run: node data/results.ts (no key and no model needed) */
import { readFileSync } from "node:fs";

const load = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const calls = (run: any, tool: string) => run.steps.flatMap((step: any) => step.calls).filter((call: any) => call.tool === tool);

const { runs } = load("trial.json");
for (const list of ["raw error", "our text", "works"]) {
  const these = runs.filter((run: any) => run.list === list), counts = these.map((run: any) => calls(run, "list_tasks").length);
  const late = these.filter((run: any) => calls(run, "draft_task").some((call: any) => call.args.document === "D1"));
  console.log(`${list}: ${counts.filter((n: number) => n > 1).length} of ${these.length} runs called list_tasks again, ${counts.reduce((a: number, b: number) => a + b)} calls in all, at most ${Math.max(...counts)} in one run. ${late.length} runs drafted a task from D1, the late lamps`);
}

// The last lab's recording: 20 runs of the same request, without list_tasks.
const { app } = load("../../01-typed-tool-registry-with-zod/data/trial.json");
const titles = app.flatMap((run: any) => calls(run, "draft_task")).filter((call: any) => call.args.document === "D1").map((call: any) => call.args.title.toLowerCase());
console.log(`last lab: ${titles.length} of ${app.length} runs drafted the task about late lamps, with ${new Set(titles).size} different titles`);
