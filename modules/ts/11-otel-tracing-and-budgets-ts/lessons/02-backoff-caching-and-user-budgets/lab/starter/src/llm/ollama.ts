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
  hear(heard, event) {
    if (event.error) throw new Error("the provider stopped");
    heard.text += event.message?.content ?? "";
    if (event.done) Object.assign(heard, { ...ollama.read({ message: { content: "" }, ...event }), text: heard.text, done: true });
  },
  toolRequest: (route, talk) => ({
    path: "/api/chat",
    headers: {},
    body: {
      model: route.model,
      messages: [
        { role: "system", content: talk.instructions },
        { role: "user", content: talk.request },
        ...talk.steps.flatMap(({ text, calls, results }) => [
          { role: "assistant", content: text, tool_calls: calls.map((call, index) => ({ id: call.id, type: "function", function: { index, name: call.name, arguments: call.args } })) },
          ...results.map((one) => ({ role: "tool", tool_name: one.name, tool_call_id: one.id, content: one.text })), // older versions ignore the ID and go by the order
        ]),
      ],
      tools: talk.tools.map(({ name, description, schema }) => ({ type: "function", function: { name, description, parameters: schema } })),
      stream: false,
      think: false,
      options: { num_ctx: route.window, num_predict: talk.maxOutput, temperature: 0 },
    },
  }),
  readStep: (body) => ({
    ...ollama.read(body),
    calls: (body.message.tool_calls ?? []).map((call: any, index: number) => ({ id: call.id || `call_${index}`, name: call.function.name, args: call.function.arguments })),
  }),
};
