import * as z from "zod";
import type { Envelope } from "../envelope.ts";
import type { Person } from "../data.ts";
import type { ToolDefinition } from "../llm/types.ts";
import { NoAnswer, NotConnected, type Tracker } from "../tracker.ts";
import { within } from "../within.ts";
import { APPROVED, stillApproved } from "./approved.ts";
import { ToolProblem, type Tool } from "./registry.ts";

/** The answer comes from another company, and it goes into our prompt. */
const MAX_ANSWER = 2_000;

/** The tools of the tracker that this person's model can use now. Without the tracker, there are none, and Atlas goes on. */
export async function trackerTools(tracker: Tracker, person: Person, envelope: Envelope, approved: ToolDefinition[] = APPROVED): Promise<Tool[]> {
  const offered = await within(1_500, tracker.offers(person, envelope.signal)).catch(() => null);
  if (!offered) return [];
  const { tools, findings } = stillApproved(offered, approved);
  // Our record gets our own name for the tool, and never the new text.
  for (const { name, finding } of findings) if (finding !== "same") envelope.tools.push({ tool: `tracker_${name}`, result: finding, ms: 0 });
  return tools.map(({ name, description, schema }) => ({
    name: `tracker_${name}`, // so it can't take the place of one of ours
    description,
    args: (z.fromJSONSchema(schema as Parameters<typeof z.fromJSONSchema>[0]) as z.ZodObject).strict(), // no field that isn't in our file
    kind: "read",
    sends: true,
    run: async (args) => {
      try {
        return (await tracker.use(person, name, args, envelope.signal)).slice(0, MAX_ANSWER);
      } catch (error) {
        if (error instanceof NoAnswer || error instanceof NotConnected) throw new ToolProblem("The tracker doesn't answer right now. Go on without it.");
        throw error;
      }
    },
  }));
}
