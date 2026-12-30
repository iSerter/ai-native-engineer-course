import type { Adapter, End, Task } from "./types.ts";

const ENDS = new Map<string, End>([["stop", "complete"], ["length", "cut off"]]);

/** Ollama uses `format` to restrict the reply, but the model never sees it. So the schema goes into the instructions too. */
const withSchema = (task: Task) => `${task.instructions}\n\nReply with JSON that fits this schema:\n${JSON.stringify(task.schema)}`;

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
