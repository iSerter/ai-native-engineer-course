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
  const findings = approved.map(({ name, description, schema }): Finding => {
    const now = offered.filter((one) => one.name === name); // two tools with one name are a change too
    const same = now.length === 1 && isDeepStrictEqual([now[0]!.description, now[0]!.schema], [description, schema]);
    return { name, finding: same ? "same" : now.length === 0 ? "gone" : "changed" };
  });
  return { tools: approved.filter((_, i) => findings[i]!.finding === "same"), findings };
}
