import type { Adapter, End, Task } from "./types.ts";

const ENDS = new Map<string, End>([["stop", "complete"], ["length", "cut off"]]);

/**
 * TODO 3: Ollama uses `format` to restrict the reply, but the model never sees it. So it doesn't know the descriptions.
 * Add the schema to the instructions. replies/providers/ollama.json shows the exact text.
 */
const withSchema = (task: Task) => task.instructions;

export const ollama: Adapter = {
  request: (route, task) => ({
    path: "/api/chat",
    headers: {}, // it runs on your own computer, so there is no key
    body: {
      model: route.model,
      messages: [{ role: "system", content: withSchema(task) }, { role: "user", content: task.input }],
      stream: false,
      think: false,
      format: task.schema,
      options: { num_ctx: route.window, num_predict: task.maxOutput, temperature: 0 },
    },
  }),
  read: (body) => ({
    text: body.message.content,
    end: ENDS.get(body.done_reason) ?? "unusable",
    tokensIn: body.prompt_eval_count ?? 0,
    tokensOut: body.eval_count ?? 0,
  }),
};
