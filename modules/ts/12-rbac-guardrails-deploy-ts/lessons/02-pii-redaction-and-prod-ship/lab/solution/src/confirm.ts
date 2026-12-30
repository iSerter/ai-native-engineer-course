import type { Person } from "./data.ts";
import type { Drafts } from "./drafts.ts";
import type { Envelope } from "./envelope.ts";
import type { Library } from "./library.ts";
import { may } from "./rights.ts";
import { quoteIn } from "./rules.ts";
import { KEY_MS, NoAnswer, NotConnected, type Tracker } from "./tracker.ts";

export type Confirmed =
  | { status: "created"; task: string }
  /** For the person, so these say what they can do next. */
  | { status: "not found" | "changed" | "unknown" | "not connected" | "not allowed"; message: string };

const GONE: Confirmed = { status: "not found", message: "This draft is no longer there. Please ask for new ones." };

/**
 * Runs when a person presses "Create". It isn't in the model's list of tools, so a model can't say yes for them.
 * It can run any number of times for one draft, and there is still only one task.
 */
export async function confirmDraft(deps: { library: Library; drafts: Drafts; tracker: Tracker }, envelope: Envelope, person: Person, id: string): Promise<Confirmed> {
  const draft = await deps.drafts.find(person, id);
  if (!draft) return GONE;
  if (draft.created) return { status: "created", task: draft.created };
  if (!may(person, "create_task")) return { status: "not allowed", message: "You can't create tasks yet. Please ask somebody in your team." };
  const now = Date.now();
  if (draft.asked === null) {
    // The draft may be old. Check again whatever can change.
    const document = await deps.library.find(person, draft.document);
    if (!document || !quoteIn(draft.quote, document.text)) return { status: "changed", message: "The document has changed since this was drafted. Please ask for new drafts." };
    if (!(await deps.drafts.markAsked(draft.id, now))) return GONE;
  } else if (now - draft.asked > KEY_MS) {
    // The task may exist, but the tracker may have forgotten the key. Only a look can tell.
    return { status: "unknown", message: "We never heard if this task was created. Please look in the tracker first." };
  }
  // From here on the task may exist, so ask with the same key until we know.
  envelope.enter("action");
  try {
    // The tracker belongs to another company. So it gets the title that the person has read, and only the ID of the document, never its text.
    // The key comes from the draft, so every click and every try for this draft has the same one.
    const task = await envelope.wait(deps.tracker.create(person, { title: draft.title, because: `${draft.document} in Atlas` }, `task:${draft.id}`, envelope.signal));
    await deps.drafts.markCreated(draft.id, task);
    return { status: "created", task };
  } catch (error) {
    if (error instanceof NotConnected) {
      await deps.drafts.takeBack(draft.id, now);
      return { status: "not connected", message: "Atlas may not use your tracker yet. Open /tracker/connect, and then press Create again." };
    }
    if (!(error instanceof NoAnswer)) throw error;
    return { status: "unknown", message: "We don't know yet if the task was created. Press Create again. You won't get it twice." };
  }
}
