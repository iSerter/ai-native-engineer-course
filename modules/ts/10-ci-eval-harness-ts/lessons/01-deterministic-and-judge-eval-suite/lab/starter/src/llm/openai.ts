import type { Adapter, End, Route } from "./types.ts";

const to = (route: Route) => ({ path: "/v1/responses", headers: { authorization: `Bearer ${route.key ?? ""}` } });

export const openai: Adapter = {
  request: (route, task) => ({
    ...to(route),
    body: {
      model: route.model,
      instructions: task.instructions,
      input: task.input,
      max_output_tokens: task.maxOutput,
      reasoning: { effort: "none" }, // it would count towards max_output_tokens
      text: { format: { type: "json_schema", name: "reply", strict: true, schema: task.schema } },
      store: false, // the default keeps every reply for at least 30 days
    },
  }),
  read: (body) => {
    const parts = body.output.filter((item: any) => item.type === "message" && item.phase !== "commentary").flatMap((item: any) => item.content);
    return {
      text: parts.filter((part: any) => part.type === "output_text").map((part: any) => part.text).join(""),
      end: endOf(body, parts),
      tokensIn: body.usage?.input_tokens ?? 0,
      tokensOut: body.usage?.output_tokens ?? 0,
    };
  },
  hear(heard, event) {
    if (event.type === "response.output_text.delta") heard.text += event.delta;
    // the last event has the whole reply again, in the format that we know already
    if (["response.completed", "response.incomplete", "response.failed"].includes(event.type)) Object.assign(heard, openai.read(event.response), { done: true });
    if (event.type === "error") throw new Error("the provider stopped");
  },
  toolRequest: (route, talk) => ({
    ...to(route),
    body: {
      model: route.model,
      instructions: talk.instructions,
      input: [
        { role: "user", content: talk.request },
        ...talk.steps.flatMap(({ text, calls, results }) => [
          ...(text ? [{ role: "assistant", phase: "commentary", content: text }] : []), // what it said before the calls
          ...calls.map((call) => ({ type: "function_call", call_id: call.id, name: call.name, arguments: JSON.stringify(call.args) })),
          ...results.map((one) => ({ type: "function_call_output", call_id: one.id, output: one.text })), // there is no field for errors
        ]),
      ],
      tools: talk.tools.map(({ name, description, schema }) => ({ type: "function", name, description, strict: true, parameters: schema })),
      max_output_tokens: talk.maxOutput,
      reasoning: { effort: "none" },
      store: false,
    },
  }),
  readStep: (body) => ({
    ...openai.read(body),
    text: body.output.filter((item: any) => item.type === "message").flatMap((item: any) => item.content).map((part: any) => part.text ?? "").join("\n"),
    calls: body.output.filter((item: any) => item.type === "function_call").map((item: any) => ({ id: item.call_id, name: item.name, args: parsed(item.arguments) })),
  }),
};

/** The arguments are JSON in a string. If they are broken, the tool's check says so. */
function parsed(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}

function endOf(body: any, parts: any[]): End {
  if (parts.some((part) => part.type === "refusal")) return "declined"; // the status is still "completed"
  if (body.status === "completed") return "complete";
  if (body.incomplete_details?.reason === "max_output_tokens") return "cut off";
  return body.incomplete_details?.reason === "content_filter" ? "declined" : "unusable";
}
