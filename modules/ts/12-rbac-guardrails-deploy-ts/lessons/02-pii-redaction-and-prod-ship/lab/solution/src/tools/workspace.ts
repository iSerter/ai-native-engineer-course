import { randomUUID } from "node:crypto";
import * as z from "zod";
import { wordsIn } from "../contract.ts";
import { quoteIn } from "../rules.ts";
import { NoAnswer, NotConnected } from "../tracker.ts";
import { defineTool, Registry, ToolProblem, type Session } from "./registry.ts";

/** Only documents that this person can read. For any other ID the answer is the same, so it doesn't tell which ones exist. */
async function documentFor(session: Session, id: string) {
  const document = await session.library.find(session.person, id);
  if (!document) throw new ToolProblem("There is no document with this ID. Call search_documents and use an ID from there.");
  return document;
}

export const searchDocuments = defineTool({
  name: "search_documents",
  description: "Finds documents of the person's team: notes, help pages and spare parts. Returns the ID and title of the best ones, the best one first.",
  args: z.object({ query: z.string().trim().min(1).max(300).describe("a question, a few words or a part number") }),
  kind: "read",
  private: true, // a title can say a lot
  run: async ({ query }, session) => (await session.library.search(session.person, query)).map((one) => `${one.id}: ${one.title}`).join("\n") || "No document fits. Try other words.",
});

export const readDocument = defineTool({
  name: "read_document",
  description: "Returns the full text of one document. Use an ID from search_documents.",
  args: z.object({ id: z.string().trim().min(1).describe("the document's ID") }),
  kind: "read",
  private: true,
  run: async ({ id }, session) => (await documentFor(session, id)).text,
});

/** The newest are enough, and a long list would leave no room for the documents. */
const MAX_TASKS = 50;

export const listTasks = defineTool({
  name: "list_tasks",
  description: "Lists the tasks that the team already has. Look here before you draft, so that no task exists twice.",
  args: z.object({}),
  kind: "read",
  run: async (_, session) => {
    try {
      const tasks = await session.tasks(), older = tasks.length - MAX_TASKS;
      return [...tasks.slice(-MAX_TASKS), ...(older > 0 ? [`(and ${older} older ones)`] : [])].join("\n") || "The team has no tasks yet.";
    } catch (error) {
      if (error instanceof NotConnected) throw new ToolProblem("This person hasn't connected the tracker, so nobody knows which tasks exist. Do not call list_tasks again. Draft the tasks anyway, and tell the person to connect the tracker in Atlas.");
      if (!(error instanceof NoAnswer)) throw error;
      // Our code has already tried twice, so another call by the model wouldn't help.
      throw new ToolProblem("The list of tasks is not available right now. Do not call list_tasks again. Draft the tasks anyway: the person sees them before anything is created.");
    }
  },
});

export const draftTask = defineTool({
  name: "draft_task",
  description: "Prepares a task for the person's team. It is created only if they say yes. Every task needs a document that shows why it is needed.",
  args: z.object({
    title: z.string().trim().min(1).refine((title) => wordsIn(title).length <= 12, "at most 12 words").describe("what to do"),
    document: z.string().trim().min(1).describe("the ID of the document that shows why"),
    quote: z.string().describe("the exact words in that document that show why"),
  }),
  kind: "write",
  run: async ({ title, document, quote }, session) => {
    if (!quoteIn(quote, (await documentFor(session, document)).text)) throw new ToolProblem("The quote isn't in this document. Read the document and copy at least two words exactly.");
    await session.keep({ id: randomUUID(), title, document, quote });
    return "Drafted. Nothing is created until the person says yes.";
  },
});

export const ours = [searchDocuments, readDocument, listTasks, draftTask];
/** What other people's assistants can use. Our own assistant can get tools of the tracker too. */
export const workspace = new Registry(ours);
