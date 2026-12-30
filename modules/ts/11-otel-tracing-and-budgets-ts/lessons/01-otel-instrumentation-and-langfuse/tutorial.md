# Lab: OpenTelemetry GenAI Spans & Self-Hosted Collector

> **Track:** TypeScript Full-Stack · **Target Video Length:** 4.5 min · **Kind:** Lab

## Why This Matters

Mia orders a report about November. It takes 6.8 seconds. Why?

Atlas writes a record for each report. These are its model calls:

```text
claude-haiku-5-5   ok         0.8 s
claude-haiku-5-5   ok         1.7 s
claude-haiku-5-5   rejected   1.9 s
claude-haiku-5-5   ok         2.0 s
claude-haiku-5-5   ok         1.9 s
claude-haiku-5-5   ok         1.3 s
claude-haiku-5-5   ok         0.9 s
```

Together that's 10.5 seconds, more than the whole report took. So some calls ran side by side. But which ones? Which call was the writer, and what did it wait for? The list doesn't say.

---

## Mental Model

![The report as a trace over 6.8 seconds. The planner comes first. Then three parts run side by side, and one of them has a rejected reply and a second try. When the slowest part is done, the writer begins, and then the critic.](./figures/trace.svg)

[The core lesson](../../../../core/11-observability-cost-control/lessons/01-opentelemetry-genai-conventions/tutorial.md) explained spans and traces. This is the same report as a trace. Now you can read it:

- The writer had to wait for the slowest part, 3.8 seconds.
- Half of that went into a reply that we rejected, because one of its claims was too long.

---

## Worked Example

Get the [lab folder](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/11-otel-tracing-and-budgets-ts/lessons/01-otel-instrumentation-and-langfuse/lab). It has the seven replies of this report, so you need no key. We recorded them with Claude Haiku 5.5 through Claude Code. There the model thinks first, and Atlas turns that off. So we took the thinking out of the times and tokens.

```bash
cd starter && npm install
npm test             # 12 of 467 fail
npm run trace        # writes the report, and prints its traces
```

The code that makes spans only uses the small package `@opentelemetry/api`. Until the rest of OpenTelemetry is started, its functions do nothing. So the other tests stay quick, and Atlas works without a collector.

### 1. A span for every model call (TODO 1)

All our model calls go through one file. So one function is enough:

```ts
return traced(`chat ${route.model}`, before, async (span) => {
  const outcome = await call(), { result, reply } = outcome;
  span.setAttributes({
    [N.outcome]: result,
    [N.tokensIn]: reply?.tokensIn, [N.tokensOut]: reply?.tokensOut,
  });
  if (result !== "ok" && result !== "rejected") failed(span, result);
  return outcome;
}, SpanKind.CLIENT);
```

`before` holds what we know before the call: the model, the provider, and the name and version of the prompt. The prompt's name tells us if this was the planner, the writer or the critic.

- **Mark a failed call yourself.** Our `call()` doesn't throw if the provider is down. It returns `http 529`. Without `failed()`, the span looks fine.
- **A rejected reply isn't an error of the provider.** But it has cost tokens. In this report, the rejected reply wrote 350 of all 1,713 output tokens. That's 20%.
- **Count all input tokens.** Anthropic counts cached tokens apart. The adapter now adds them up.

Do you have to pass the parent span to every function? No. OpenTelemetry remembers which span an `await` belongs to. That also works for our three parts, which run side by side inside LangGraph.

### 2. Carry the trace through the queue (TODO 2)

Run `npm run trace` again. The model calls are there, but one report has **four** traces:

```text
POST /reports
invoke_workflow report
POST /reports/{id}/answer
invoke_workflow report
```

The request only puts a job into the queue. The worker takes it out later, perhaps on another computer. There, nobody remembers the request.

![One trace. The request writes its place in the trace into the row of the job, and the worker reads it and continues the same trace.](./figures/queue.svg)

So we keep our place in the trace together with the job, in a new column:

```ts
propagation.inject(context.active(), carrier);
return carrier.traceparent ?? null;
// 00-0ec5f8c57011fda824671fff313b31cf-<span>-01
```

The worker reads it, and its span becomes a child of the request:

```ts
context.with(propagation.extract(ROOT_CONTEXT, { traceparent }), work)
```

This short text is a [standard of the W3C](https://www.w3.org/TR/trace-context/), so it also works between two different services.

Now we have two traces: one until Atlas asks "may I send this?", and one from Mia's answer on. We could make it one, but hours can lie between the two. Both have the attribute `atlas.report.id`, so you can find them together.

### 3. Let no text out (TODO 3)

Someone is looking for a bug, and adds one line:

```ts
span.setAttribute("question", question);
```

From now on, every question that people ask is stored in another system, where other people can read it. Atlas still works, so nobody notices.

A rule in a document doesn't stop that. So every span goes through one last door:

```ts
const attributes = Object.fromEntries(
  Object.entries(span.attributes).filter(([name]) => KNOWN.has(name)));
```

`KNOWN` has the names from `names.ts`, and nothing else. This is a list of what **may** go out. A list of what may not would never be complete.

The name of a span has to fit a pattern too, or it becomes `?`. Events, links and error messages stay here, because a message can repeat what someone wrote. OpenTelemetry's `recordException()` copies the message and the stack, so we only record the kind of error.

The door can't check values. Someone could still put a question into an attribute with a known name. So a test writes the whole report, and looks for words such as "lamp" and "parcel" in every span, before the door.

One thing goes out on purpose: `user.id`. Without it, you can't see who uses how much. It's still personal data, so use an ID from your database, and never an email address.

### 4. Keep the traces that you will need

```bash
docker compose -f telemetry/compose.yaml up -d
OTEL_EXPORTER_OTLP_ENDPOINT=http://127.0.0.1:4318 npm run trace
```

Atlas sends its spans to a collector. The collector waits until a trace is complete, and then decides:

```yaml
policies:   # shortened, the whole file is in the lab
  - { name: errors, type: status_code, … }
  - { name: rejected replies, type: string_attribute, … }
  - { name: slow, type: latency, latency: { threshold_ms: 10000 } }
  - { name: one in ten of the others, type: probabilistic, … }
```

Our report had a rejected reply, so it's kept. After 30 seconds, you find it in [Jaeger](https://www.jaegertracing.io/) at `http://127.0.0.1:16686`.

Would you like to use [Langfuse](https://langfuse.com/integrations/native/opentelemetry)? It understands the same format and most of the same names. Change the exporter in `collector.yaml`, and nothing in Atlas. One thing is different: it reads the name of a prompt from [a name of its own](https://langfuse.com/integrations/native/opentelemetry), so rename that attribute in the collector. If you host it yourself, it needs [more than one container](https://langfuse.com/self-hosting): PostgreSQL, ClickHouse, Redis and a file storage. That's why this lab uses Jaeger.

---

## Common Pitfalls

- **An ID in the name of a span.** `POST /reports/12942119…` gives every request a name of its own, and you can't compare them. Write `POST /reports/{id}`, and put the ID into an attribute.
- **Deciding too early.** The collector decides 30 seconds after the first span of a trace has arrived. But a job can wait in the queue, and then run for up to five minutes. In production, wait as long as both together, or an error at the end comes too late for the decision.
- **Trusting a trace after a crash.** A span is sent when it ends. If a worker is killed, its open span is lost, and so are the finished ones of the last seconds, because they are sent in groups. You may see calls without a parent. The next worker continues the same trace, so you see its run too.

---

## Key Takeaway

> **Give every model call and every tool call a span with a standard name, keep the trace ID with the job, and never record what people write.**
