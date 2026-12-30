import type { Result, Running } from "../src/brief.ts";
import type { Brief, Change } from "../src/briefs.ts";
import type { Document } from "../src/data.ts";
import { eventsIn } from "../src/events.ts";

/** Everything that a brief can look like on the page: what the server says, and what only the page can know. */
export type Shown = Running | Brief | Exclude<Result, { status: "failed" | "done" }> | { status: "failed" } | { status: "stopped"; reason: "connection lost"; text: string } | { status: "not signed in" };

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

/** Opens a brief from before. null: it isn't there, or it belongs to somebody else. */
export async function openBrief(id: string): Promise<Brief | { status: "not signed in" } | null> {
  const response = await fetch(`/briefs/${id}`).catch(() => null);
  if (response?.status === 401) return { status: "not signed in" };
  return response?.ok ? response.json() : null;
}

/** "lost" means that we heard nothing. The change may be saved or not, and trying again is safe, because it names the version. */
export async function sendChange(id: string, change: Change): Promise<{ status: "saved" | "changed elsewhere"; brief: Brief } | { status: "lost" }> {
  try {
    const response = await fetch(`/briefs/${id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(change) });
    return response.ok || response.status === 409 ? await response.json() : { status: "lost" };
  } catch {
    return { status: "lost" };
  }
}

/** "gone" means that there is no such document for this person now. */
export async function openDocument(id: string): Promise<Document | "gone" | "lost"> {
  try {
    const response = await fetch(`/documents/${id}`);
    return response.ok ? await response.json() : response.status === 404 ? "gone" : "lost";
  } catch {
    return "lost";
  }
}
