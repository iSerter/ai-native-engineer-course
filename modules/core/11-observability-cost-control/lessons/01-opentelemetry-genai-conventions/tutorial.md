# Vendor-Neutral Tracing with OpenTelemetry GenAI

> **Track:** Core Architecture · **Target Video Length:** 4 min · **Kind:** Concept

## Why This Matters

The lamp shop has a support assistant. It reads a message, looks up orders and parcels with tools, and prepares refunds. We sent it twelve messages from twelve customers. This is the log:

```text
POST /support  200  2.3s
POST /support  200  4.8s
POST /support  200  8.5s
POST /support  200  9.2s
... eight more, all 200, 1.5s to 5.0s
```

Every line says 200. But one of these twelve requests used 69% of all the input tokens.

Which one? The slowest took 9.2 seconds, but another took 8.5. The log can't tell you. It doesn't know about tokens, tools or prompts. It saw a request come in and an answer go out.

---

## Mental Model

One request to an agent is many steps. Record each step as a **span**: a name, a start, a duration and a few facts. All spans of one request carry the same trace ID, and each one knows which span it belongs to. Together they are a **trace**.

![One request as a trace. A span for the whole request takes 9.2 seconds. Inside it, five model calls and four tool calls follow one another: list_orders, delivery_status twice, and prepare_refund.](./figures/trace.svg)

This is the 9.2-second line from the log. Now you can see what it did.

**OpenTelemetry** is an open standard for recording spans. It also says [what to call things](https://github.com/open-telemetry/semantic-conventions-genai) when a step is a model call or a tool call. If you use those names, the tools that read them already understand your data.

---

## Worked Example

### 1. Put a span around every step

```text
function answer(message, customer):
  with span("invoke_agent support"):
    repeat at most 12 times:
      with span("chat " + model) as step:
        reply = call_model(...)
        step.set(customer number, prompt version, input and output tokens)

      if reply is an answer: return it

      with span("execute_tool " + reply.tool):
        result = run_tool(reply.tool, reply.arguments)
```

Here, `with` means: end the span even when the step fails, and record the error. Some SDKs leave that to you. And if a tool returns an error as its result, nothing was thrown, so set `error.type` yourself.

Put the customer number on every span, not only on the outer one. Then you can add up the tokens for each customer.

### 2. Use the standard names

This is the second model call of that request:

```json
{
  "name": "chat claude-haiku-5-5",
  "duration_ms": 2729,
  "attributes": {
    "gen_ai.operation.name": "chat",
    "gen_ai.provider.name": "anthropic",
    "gen_ai.request.model": "claude-haiku-5-5",
    "gen_ai.prompt.name": "support",
    "gen_ai.prompt.version": "0cb3f522",
    "gen_ai.usage.input_tokens": 18996,
    "gen_ai.usage.output_tokens": 537,
    "user.id": "31"
  }
}
```

A tool span has `gen_ai.tool.name`. The prompt version is the one from [module 3](../../../03-structured-outputs-prompts/lessons/01-prompts-as-versioned-code/tutorial.md), so you can compare the cost before and after a change.

These names aren't final. In December 2026 the whole GenAI part has the status "Development", and it moved to its own repository. Keep the names in one file of your code, so that a rename is one change.

### 3. Ask your question

Say each span is a row in a table, with a column for each value you need:

```sql
SELECT trace_id, user_id, COUNT(*) AS model_calls,
       SUM(input_tokens) AS tokens_in
FROM spans
WHERE operation = 'chat'
GROUP BY trace_id, user_id
ORDER BY tokens_in DESC
LIMIT 3;
```

| trace_id | user_id | model_calls | tokens_in |
| :--- | ---: | ---: | ---: |
| `e6b104c7…` | 31 | 5 | **77,451** |
| `43bbfcb1…` | 18 | 6 | 7,590 |
| `60c9de4b…` | 11 | 4 | 4,240 |

Customer 31 is Hotel Noord. All other customers together used 34,949. What the hotel's request did with so many tokens is the next lesson.

Two things can make this number wrong:

- **Counting twice.** The span for the whole request may carry the total of its calls. If you add up every span, the twelve requests used 224,800 tokens instead of 112,400. That's why the query has `WHERE operation = 'chat'`.
- **Cached tokens.** Anthropic counts them apart. For the call above, its `input_tokens` field said **2**. The other 18,994 were in `cache_creation_input_tokens`. The standard wants [all of them added up](https://github.com/open-telemetry/semantic-conventions-genai/blob/main/docs/anthropic/registry/spans/refinement.anthropic.gen_ai.client.inference.md) in `gen_ai.usage.input_tokens`. Record the cached part as well, because it has another price.

### 4. Send it wherever you like

Your code sends spans in one format, OTLP. Where they go is a setting:

```text
OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318
```

That can be [Jaeger](https://www.jaegertracing.io/docs/latest/getting-started/) on your laptop, a service such as [Langfuse](https://langfuse.com/integrations/native/opentelemetry), or a collector of your own that passes them on. A service usually needs a key in the headers too. We sent this trace with the OpenTelemetry SDK to two small receivers of our own and changed only the address. Both got the same ten spans.

[Read the runs and the code](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/core/11-observability-cost-control/lessons/01-opentelemetry-genai-conventions/data). The answers are real, from Claude Haiku 5.5. The shop is made up, and we put two mistakes into its tools, which the next lesson finds. The times in the log are the times of all model and tool calls, added up.

---

## Common Pitfalls

- **Recording what customers write.** Messages, prompts and answers can hold names and addresses. The standard says to leave them out unless you switch them on. Record a customer number, not a name.
- **Keeping one trace in ten.** If you choose at random, you will probably throw away the one you need. Decide [at the end of the request](https://opentelemetry.io/docs/concepts/sampling/), and keep every trace that failed or used many tokens. That needs a collector that holds each trace until it is complete. And count your total tokens with a metric, because dropped traces are missing from the sum.
- **Losing the trace on the way.** When a job goes through a queue, a worker starts a new trace unless you [pass the trace ID along](https://opentelemetry.io/docs/concepts/context-propagation/) with the job.

---

## Key Takeaway

> **Record each model call and each tool call as a span with the standard names, so that you can ask later what a request did and what it cost.**
