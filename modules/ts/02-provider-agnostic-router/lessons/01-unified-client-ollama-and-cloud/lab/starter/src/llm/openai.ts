import type { Adapter } from "./types.ts";

/**
 * TODO 1: the same job as anthropic.ts, for OpenAI's Responses API.
 *
 * request: POST /v1/responses, with the header "authorization: Bearer <key>". The names in the body are
 *   model, instructions, input, max_output_tokens, reasoning.effort, text.format and store.
 *   replies/providers/openai.json shows a whole request for a tiny task.
 * read: look at the cases in the same file. The text isn't always in the first item of `output`, a message with the
 *   phase "commentary" isn't the answer, and a declined request still has the status "completed".
 */
export const openai: Adapter = {
  request: () => { throw new Error("TODO 1"); },
  read: () => { throw new Error("TODO 1"); },
};
