import type { Document } from "./data.ts";
import { INSTRUCTIONS, promptFor, SCHEMA } from "./model.ts";

/** The most tokens we allow for a reply. */
export const MAX_OUTPUT = 800;

/** An estimate that is too high on purpose. We measured between 1.6 and 3.5 bytes for one token, depending on the text. */
export const tokens = (text: string) => Math.ceil(Buffer.byteLength(text) / 1.5);

export type Plan = { read: Document[]; notRead: Document[]; tokensIn: number };

/** Chooses the documents that fit into the window, together with everything else and the reply. A document goes in whole or not at all. */
export function fit(question: string, documents: Document[], window: number): Plan {
  const plan: Plan = { read: [], notRead: [], tokensIn: tokens(INSTRUCTIONS) + tokens(JSON.stringify(SCHEMA)) + tokens(promptFor(question, [])) };
  for (const document of documents) {
    const size = tokens(promptFor("", [document])); // a little more than the document alone
    if (plan.tokensIn + size + MAX_OUTPUT > window) plan.notRead.push(document);
    else {
      plan.read.push(document);
      plan.tokensIn += size;
    }
  }
  return plan;
}
