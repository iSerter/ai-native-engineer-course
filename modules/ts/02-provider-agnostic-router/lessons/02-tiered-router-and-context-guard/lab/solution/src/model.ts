import type { Document } from "./data.ts";
import type { Attempt } from "./llm/types.ts";

export type Point = { claim: string; document: string; quote: string };
export type Reading = { points: Point[]; missing: string[] };
/** What the rest of the app knows about models: a question and documents go in, something unchecked comes out. */
export type AskModel = (question: string, documents: Document[], signal: AbortSignal, report: (attempt: Attempt) => void) => Promise<unknown>;

export const INSTRUCTIONS = `You read a company's documents and pick out what answers a question.
Return the points that answer the question, at most four, the most important first. For each one, give:
- claim: one short sentence in your own words
- document: the ID of the document it comes from
- quote: the exact words in that document that show it
Use only documents that really help. If nothing in the documents answers the question, return no points.
In "missing", list up to three things that the question asks for and the documents don't say. Leave it empty if they answer everything.`;

export const SCHEMA = {
  type: "object",
  properties: {
    points: {
      type: "array",
      items: {
        type: "object",
        properties: { claim: { type: "string" }, document: { type: "string" }, quote: { type: "string" } },
        required: ["claim", "document", "quote"],
        additionalProperties: false,
      },
    },
    missing: { type: "array", items: { type: "string" } },
  },
  required: ["points", "missing"],
  additionalProperties: false,
};

export const promptFor = (question: string, documents: Document[]) =>
  JSON.stringify({ question, documents: documents.map(({ id, title, text }) => ({ id, title, text })) });

/** The model's answer is only text until this function has looked at it. */
export function readReply(reply: unknown): Reading | null {
  const { points, missing } = (reply ?? {}) as { points?: unknown; missing?: unknown };
  if (!Array.isArray(points) || !Array.isArray(missing)) return null;
  const text = (value: unknown) => typeof value === "string" && value.trim() !== "";
  const fits = points.every((point) => text(point?.claim) && text(point?.document) && text(point?.quote)) && missing.every(text);
  return fits ? { points, missing } : null;
}
