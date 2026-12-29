import type { Adapter } from "./types.ts";

/**
 * TODO 2: the same job for a local model in Ollama.
 *
 * request: POST /api/chat, without a key. The instructions are a message with the role "system". The names in the
 *   body are model, messages, stream, think, format and options.num_predict (the output limit).
 *   replies/providers/ollama.json shows a whole request for a tiny task.
 * read: look at the cases in the same file.
 */
export const ollama: Adapter = {
  request: () => { throw new Error("TODO 2"); },
  read: () => { throw new Error("TODO 2"); },
};
