import type { Adapter, End } from "./types.ts";

const ENDS = new Map<string, End>([["stop", "complete"], ["length", "cut off"]]);

export const ollama: Adapter = {
  request: (route, task) => ({
    path: "/api/chat",
    headers: {}, // it runs on your own computer, so there is no key
    body: {
      model: route.model,
      messages: [{ role: "system", content: task.instructions }, { role: "user", content: task.input }],
      stream: false,
      think: false,
      format: task.schema,
      // TODO 2: tell Ollama how large the window is, with options.num_ctx. replies/providers/ollama.json shows where it goes.
      options: { num_predict: task.maxOutput, temperature: 0 },
    },
  }),
  read: (body) => ({
    text: body.message.content,
    end: ENDS.get(body.done_reason) ?? "unusable",
    tokensIn: body.prompt_eval_count ?? 0,
    tokensOut: body.eval_count ?? 0,
  }),
};
