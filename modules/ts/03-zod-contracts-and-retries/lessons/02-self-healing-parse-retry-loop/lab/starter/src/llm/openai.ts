import type { Adapter, End } from "./types.ts";

export const openai: Adapter = {
  request: (route, task) => ({
    path: "/v1/responses",
    headers: { authorization: `Bearer ${route.key ?? ""}` },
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
      tokensIn: body.usage.input_tokens,
      tokensOut: body.usage.output_tokens,
    };
  },
};

function endOf(body: any, parts: any[]): End {
  if (parts.some((part) => part.type === "refusal")) return "declined"; // the status is still "completed"
  if (body.status === "completed") return "complete";
  if (body.incomplete_details?.reason === "max_output_tokens") return "cut off";
  return body.incomplete_details?.reason === "content_filter" ? "declined" : "unusable";
}
