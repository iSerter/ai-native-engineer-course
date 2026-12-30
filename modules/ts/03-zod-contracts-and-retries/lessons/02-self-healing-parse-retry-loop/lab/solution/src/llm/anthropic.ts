import type { Adapter, End } from "./types.ts";

const ENDS = new Map<string, End>([["end_turn", "complete"], ["max_tokens", "cut off"], ["model_context_window_exceeded", "cut off"], ["refusal", "declined"]]);

export const anthropic: Adapter = {
  request: (route, task) => ({
    path: "/v1/messages",
    headers: { "x-api-key": route.key ?? "", "anthropic-version": "2026-10-21" },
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
    tokensIn: body.usage.input_tokens,
    tokensOut: body.usage.output_tokens,
  }),
};
