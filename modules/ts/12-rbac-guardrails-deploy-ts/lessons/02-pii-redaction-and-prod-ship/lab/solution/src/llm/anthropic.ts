import type { Adapter, End, Route } from "./types.ts";

const ENDS = new Map<string, End>([["end_turn", "complete"], ["max_tokens", "cut off"], ["model_context_window_exceeded", "cut off"], ["refusal", "declined"]]);

const to = (route: Route) => ({ path: "/v1/messages", headers: { "x-api-key": route.key ?? "", "anthropic-version": "2026-10-21" } });

/** Anthropic counts cached tokens apart. The standard for traces wants all of them in one number. */
const allTokensIn = (usage: any): number => usage.input_tokens + (usage.cache_read_input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0);

export const anthropic: Adapter = {
  request: (route, task) => ({
    ...to(route),
    body: {
      model: route.model,
      system: task.instructions,
      messages: [{ role: "user", content: task.input }],
      max_tokens: task.maxOutput,
      thinking: { type: "disabled" }, // it would count towards max_tokens, and some models don't let you turn it off
      output_config: { format: { type: "json_schema", schema: task.schema } },
    },
  }),
  read: (body) => ({
    text: body.content.filter((block: any) => block.type === "text").map((block: any) => block.text).join(""),
    end: ENDS.get(body.stop_reason) ?? "unusable",
    tokensIn: allTokensIn(body.usage),
    tokensOut: body.usage.output_tokens,
  }),
  hear(heard, event) {
    if (event.type === "message_start") heard.tokensIn = allTokensIn(event.message.usage);
    if (event.type === "content_block_delta" && event.delta.type === "text_delta") heard.text += event.delta.text;
    if (event.type === "message_delta") {
      if (event.delta.stop_reason) heard.end = ENDS.get(event.delta.stop_reason) ?? "unusable";
      heard.tokensOut = event.usage?.output_tokens ?? heard.tokensOut;
    }
    if (event.type === "message_stop") heard.done = true;
    if (event.type === "error") throw new Error("the provider stopped"); // such as "overloaded", after a 200
  },
  toolRequest: (route, talk) => ({
    ...to(route),
    body: {
      model: route.model,
      system: talk.instructions,
      messages: [
        { role: "user", content: talk.request },
        ...talk.steps.flatMap(({ text, calls, results }) => [
          { role: "assistant", content: [...(text ? [{ type: "text", text }] : []), ...calls.map((call) => ({ type: "tool_use", id: call.id, name: call.name, input: call.args }))] },
          { role: "user", content: results.map((one) => ({ type: "tool_result", tool_use_id: one.id, content: one.text, is_error: one.error })) }, // all of them in one message
        ]),
      ],
      tools: talk.tools.map(({ name, description, schema }) => ({ name, description, strict: true, input_schema: schema })),
      max_tokens: talk.maxOutput,
      thinking: { type: "disabled" },
    },
  }),
  readStep: (body) => ({
    ...anthropic.read(body),
    end: body.stop_reason === "tool_use" ? "complete" : (ENDS.get(body.stop_reason) ?? "unusable"),
    calls: body.content.filter((block: any) => block.type === "tool_use").map((block: any) => ({ id: block.id, name: block.name, args: block.input })),
  }),
};
