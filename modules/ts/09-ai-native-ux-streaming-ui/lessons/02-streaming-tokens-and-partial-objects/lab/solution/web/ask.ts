import type { Result, Running } from "../src/brief.ts";
import { eventsIn } from "../src/events.ts";

/** Everything that a brief can look like on the page: what the server says, and what only the page can know. */
export type Shown = Running | Exclude<Result, { status: "failed" }> | { status: "failed" } | { status: "stopped"; reason: "connection lost"; text: string } | { status: "not signed in" };

const START: Running = { status: "running", step: "search", documents: [], text: "", attempt: 1 };

/** Asks for a brief, and shows every state that arrives. The last one that it shows is never "running". */
export async function askAtlas(question: string, signal: AbortSignal, show: (now: Shown) => void): Promise<void> {
  let last: Shown = START;
  show(last);
  try {
    const response = await fetch("/briefs", { method: "POST", headers: { "content-type": "application/json", accept: "text/event-stream" }, body: JSON.stringify({ question }), signal });
    if (response.status === 401) return show({ status: "not signed in" });
    if (!response.ok || !response.body) return show({ status: "failed" });
    for await (const state of eventsIn(response.body)) show(last = state);
  } catch {
    if (signal.aborted) return; // the person has stopped it, and the page says so already
  }
  if (last.status === "running") show({ status: "stopped", reason: "connection lost", text: last.text }); // the points were checked, so they can stay
}
