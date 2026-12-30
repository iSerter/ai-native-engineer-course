#!/usr/bin/env node
/** Makes the numbers of the tutorial from the recorded runs. Run: node data/results.ts (no key and no model needed) */
import { readFileSync } from "node:fs";

const { app, twelve } = JSON.parse(readFileSync(new URL("trial.json", import.meta.url), "utf8"));
const calls = (run: any) => run.steps.flatMap((step: any) => step.calls);
const asksForD4 = (run: any) => calls(run).some((call: any) => call.args.id === "D4");
const everyTask = twelve.filter((run: any) => run.request.startsWith("Read our documents"));
console.log(`asks for D4: ${app.filter(asksForD4).length} of ${app.length} runs in the app, ${everyTask.filter(asksForD4).length} of ${everyTask.length} runs of the same request with twelve documents`);
console.log(`a tool showed "D4:" first: ${[...app, ...twelve].filter((run: any) => calls(run).some((call: any) => /\bD4:/.test(call.answer))).length} runs`);
for (const [name, runs] of [["app", app], ["twelve documents", twelve], ["all", [...app, ...twelve]]] as const) {
  const replies = runs.flatMap((run: any) => run.steps).filter((step: any) => step.calls.length > 0), several = replies.filter((step: any) => step.calls.length > 1);
  const mixed = replies.filter((step: any) => new Set(step.calls.map((call: any) => call.tool === "draft_task")).size > 1);
  const drafts = several.filter((step: any) => step.calls.filter((call: any) => call.tool === "draft_task").length > 1);
  const steps = runs.map((run: any) => run.steps.length).sort((a: number, b: number) => a - b);
  console.log(`${name}: ${runs.length} runs of ${steps[0]} to ${steps.at(-1)} replies. ${several.length} of ${replies.length} replies with calls have more than one, ${drafts.length} of them several drafts, ${mixed.length} both reads and drafts`);
}
