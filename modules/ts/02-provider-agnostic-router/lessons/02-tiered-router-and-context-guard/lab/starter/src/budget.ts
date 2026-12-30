import type { Document } from "./data.ts";

/** The most tokens we allow for a reply. */
export const MAX_OUTPUT = 800;

/** An estimate that is too high on purpose. We measured between 1.6 and 3.5 bytes for one token, depending on the text. */
export const tokens = (text: string) => Math.ceil(Buffer.byteLength(text) / 1.5);

export type Plan = { read: Document[]; notRead: Document[]; tokensIn: number };

/**
 * TODO 1: choose the documents that fit into the window.
 * - Start with what is always sent: the instructions, the schema and the question. Room for the reply (MAX_OUTPUT) counts too.
 * - Then go through the documents in order. One goes in whole or not at all, and after a long one, the next still gets a chance.
 * - `tokensIn` is the estimate for the whole prompt, without the reply.
 * `promptFor` in model.ts shows how documents look in the prompt.
 */
export function fit(question: string, documents: Document[], window: number): Plan {
  return { read: documents, notRead: [], tokensIn: tokens(question) };
}
