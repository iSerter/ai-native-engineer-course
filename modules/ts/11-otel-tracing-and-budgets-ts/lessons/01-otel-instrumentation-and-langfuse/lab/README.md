# Lab: traces for Atlas

A report takes 7 seconds. In this lab, you make it visible where the time and the tokens go. Read the lesson's [tutorial](../tutorial.md) first.

**You need** Node.js 22.18 or newer, and about 3 GB of free memory for the tests. You need no API key and no model. Docker is only for the last part, and you can leave it out.

`starter/` is the solution of the last lab. New in it:

- `src/telemetry/names.ts`: all names that a span may use.
- `src/telemetry/spans.ts`: does work inside a span, and carries a trace to another process.
- `src/telemetry/model-call.ts`: the span for a model call.
- `src/telemetry/setup.ts`: starts OpenTelemetry, and is the last door before a span leaves Atlas.
- `demo/trace.ts`: writes one report and prints its traces. That's `npm run trace`.
- `replies/traced.json`: the seven replies of a recorded report, with their times and tokens. We asked Claude Haiku 5.5 through Claude Code. There it thinks before it writes, and Atlas turns that off. So we measured the thinking and took it out of the times and tokens.
- `telemetry/`: a collector and Jaeger for your own computer.
- A new column `trace` in the table `reports`.

The spans for requests, reports, searches, tools and mails are already there.

```bash
cd starter
npm install
npm test           # 12 of 467 tests fail
npm run trace      # four traces for one report, and no model call in them
```

## Steps

1. **TODO 1:** give every model call a span. In `src/telemetry/model-call.ts`.
2. **TODO 2:** carry the trace through the queue. In `src/telemetry/spans.ts`, `whereWeAre()` and `continueAt()`.
3. **TODO 3:** let no text out. In `src/telemetry/setup.ts`, `withoutTexts()`.

The tests have the same numbers. The test with the collector passes after TODO 3.

```bash
npm test             # all 467 pass
npm run trace        # two traces, with seven model calls
npm run typecheck
```

Compare with `solution/` when you're done.

## Look at it in Jaeger

```bash
docker compose -f telemetry/compose.yaml up -d
OTEL_EXPORTER_OTLP_ENDPOINT=http://127.0.0.1:4318 npm run trace
```

Wait 30 seconds, because the collector waits until a trace is complete. Then open http://127.0.0.1:16686 and choose the service `atlas-workspace`.

You will probably find only one of the two traces. The second one was quick and had no problem, and the collector keeps only one in ten of those.

For the app itself, put the same address into `.env` and run `npm start`. Without an address, Atlas makes no spans.

```bash
docker compose -f telemetry/compose.yaml down     # deletes the traces too
```

## Try it yourself

- Add `span.setAttribute("question", question)` in `src/brief.ts`, and run `npm run trace` with the collector. Is it in Jaeger?
- Add a policy to `telemetry/collector.yaml` that keeps every trace with a model call of more than 1,000 output tokens. The [list of policies](https://github.com/open-telemetry/opentelemetry-collector-contrib/tree/main/processor/tailsamplingprocessor) helps.
- Which part of the report is the slowest now? What would you try to make it faster?

We ran the collector and Jaeger with these versions. The lines for Langfuse in `collector.yaml` are from [its documentation](https://langfuse.com/integrations/native/opentelemetry), and we haven't run them.
