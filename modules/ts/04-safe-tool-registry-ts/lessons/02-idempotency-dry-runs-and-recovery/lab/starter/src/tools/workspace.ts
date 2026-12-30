import { randomUUID } from "node:crypto";
import * as z from "zod";
import { wordsIn } from "../contract.ts";
import { quoteIn, readableBy } from "../rules.ts";
import { defineTool, Registry, ToolProblem, type Session } from "./registry.ts";

/** Only documents that this person can read. For any other ID the answer is the same, so it doesn't tell which ones exist. */
function documentFor(session: Session, id: string) {
  const document = readableBy(session.person, session.documents).find((one) => one.id === id);
  if (!document) throw new ToolProblem("There is no document with this ID. Call search_documents and use an ID from there.");
  return document;
}

export const searchDocuments = defineTool({
  name: "search_documents",
  description: "Finds documents of the person's team by words in their title or text. Returns the ID and title of each.",
  args: z.object({ query: z.string().trim().min(1).describe("one to three words") }),
  kind: "read",
  run: ({ query }, session) => {
    const words: string[] = wordsIn(query);
    const found = readableBy(session.person, session.documents).filter((one) => words.some((word) => `${one.title} ${one.text}`.toLowerCase().includes(word)));
    return found.map((one) => `${one.id}: ${one.title}`).join("\n") || "No document has these words. Try others.";
  },
});

export const readDocument = defineTool({
  name: "read_document",
  description: "Returns the full text of one document. Use an ID from search_documents.",
  args: z.object({ id: z.string().trim().min(1).describe("the document's ID") }),
  kind: "read",
  run: ({ id }, session) => documentFor(session, id).text,
});

/** The newest are enough, and a long list would leave no room for the documents. */
const MAX_TASKS = 50;

export const listTasks = defineTool({
  name: "list_tasks",
  description: "Lists the tasks that the team already has. Look here before you draft, so that no task exists twice.",
  args: z.object({}),
  kind: "read",
  // TODO 1: `session.tasks()` throws a NoAnswer when the tracker is silent. Turn it into a ToolProblem that tells the model three things:
  // the list isn't available right now, it should not call list_tasks again, and it can draft the tasks anyway, because a person sees them first.
  // Let every other error through. The registry calls those "crashed".
  run: async (_, session) => {
    const tasks = await session.tasks(), older = tasks.length - MAX_TASKS;
    return [...tasks.slice(-MAX_TASKS), ...(older > 0 ? [`(and ${older} older ones)`] : [])].join("\n") || "The team has no tasks yet.";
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
  run: ({ title, document, quote }, session) => {
    if (!quoteIn(quote, documentFor(session, document).text)) throw new ToolProblem("The quote isn't in this document. Read the document and copy at least two words exactly.");
    session.drafts.push({ id: randomUUID(), title, document, quote });
    return "Drafted. Nothing is created until the person says yes.";
  },
});

export const workspace = new Registry([searchDocuments, readDocument, listTasks, draftTask]);
