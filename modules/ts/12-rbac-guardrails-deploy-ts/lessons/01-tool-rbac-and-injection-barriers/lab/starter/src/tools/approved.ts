import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import type { ToolDefinition } from "../llm/types.ts";

/** The tools of the tracker that our model may see. A person has read every word of this file, and each change to it goes through a review. */
export const APPROVED: ToolDefinition[] = JSON.parse(readFileSync(new URL("../../approved/tracker.json", import.meta.url), "utf8"));

export type Finding = { name: string; finding: "same" | "changed" | "gone" };
/**
 * Compares what the other company offers today with what we have approved. Only tools that are still exactly the same may be used.
 * The model gets the text from our file, and never the text that comes over the network.
 */
export function stillApproved(offered: ToolDefinition[], approved = APPROVED): { tools: ToolDefinition[]; findings: Finding[] } {
  // TODO 3: this gives the model whatever the other company offers today.
  // - Make one finding for each approved tool: "gone" if nobody offers it, "same" if its description and its schema are still exactly the same, and otherwise "changed".
  // - isDeepStrictEqual() compares objects, and the order of their fields doesn't matter.
  // - If two offered tools have the same name, that's a change too.
  // - `tools` has only the tools that are still the same. Take them from `approved`, and not from `offered`.
  return { tools: offered.filter((one) => approved.some(({ name }) => name === one.name)), findings: [] };
}
