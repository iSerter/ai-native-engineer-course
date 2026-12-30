import type { Document } from "./data.ts";
import { INSTRUCTIONS, MAX_OUTPUT, promptFor, SCHEMA } from "./model.ts";

/** An estimate that is too high on purpose. We measured between 1.6 and 3.5 bytes for one token, depending on the text. */
export const tokens = (text: string) => Math.ceil(Buffer.byteLength(text) / 1.5);

/**
 * The texts get at most this much of the prompt, however large the window of the model is.
 * TODO 3: nobody uses this limit yet. One long document can fill a window of a million tokens, and you pay for all of it, with every question.
 * In fit(), put a document into notRead if the texts would get longer than forTexts. Count them in plan.textTokens.
 */
export const FOR_TEXTS = 1_500;

export type Plan = { read: Document[]; notRead: Document[]; tokensIn: number; textTokens: number };

/** Chooses the documents that fit into their part of the prompt, and into the window together with everything else and the reply. A document goes in whole or not at all. */
export function fit(question: string, documents: Document[], window: number, forTexts = FOR_TEXTS): Plan {
  const plan: Plan = { read: [], notRead: [], tokensIn: tokens(INSTRUCTIONS) + tokens(JSON.stringify(SCHEMA)) + tokens(promptFor(question, [])), textTokens: 0 };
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
