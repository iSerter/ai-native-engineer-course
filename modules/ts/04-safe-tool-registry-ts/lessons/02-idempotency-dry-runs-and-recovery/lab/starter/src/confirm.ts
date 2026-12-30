import type { Document, Person } from "./data.ts";
import type { Drafts } from "./drafts.ts";
import type { Envelope } from "./envelope.ts";
import type { Tracker } from "./tracker.ts";

export type Confirmed =
  | { status: "created"; task: string }
  /** For the person, so these say what they can do next. */
  | { status: "not found" | "changed" | "unknown"; message: string };

/**
 * Runs when a person presses "Create". It isn't in the model's list of tools, so a model can't say yes for them.
 * It can run any number of times for one draft, and there is still only one task.
 */
export async function confirmDraft(deps: { documents: Document[]; drafts: Drafts; tracker: Tracker }, envelope: Envelope, person: Person, id: string): Promise<Confirmed> {
  // TODO 3: this creates a new task for every click. Make it safe to repeat.
  // - Find the draft with deps.drafts.find, which looks only at this person's drafts. If there is none, return "not found".
  // - If draft.created is there, return it and don't ask the tracker.
  // - If we have never asked the tracker (draft.asked), check again what can change: can this person still read the document (readableBy),
  //   and is the quote still in it (quoteIn)? If not, return "changed". If all is well, save the time in draft.asked.
  // - If we have asked before, the task may exist. Skip that check, and ask again with the same key. But after KEY_MS the tracker may have
  //   forgotten the key, so then don't ask. Return "unknown", and tell the person to look in the tracker.
  // - The key has to be the same for every click on this draft, and different for every other draft.
  // - Save the task's ID in draft.created.
  // - If the tracker throws a NoAnswer, return "unknown". Say that we don't know, and that they can press Create again. Let other errors through.
  // Every message is for the person: say what they can do next.
  const draft = deps.drafts.find(person, id)!;
  envelope.enter("action");
  const task = await envelope.wait(deps.tracker.create({ team: person.team, title: draft.title, because: draft.quote }, crypto.randomUUID(), envelope.signal));
  return { status: "created", task };
}
