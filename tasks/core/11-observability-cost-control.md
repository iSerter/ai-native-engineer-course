# Core module 11: Observability, Tracing & Cost Control

**Status:** In progress. Lessons 1 and 2 are in review. Follows [`core/10-evals-datasets-regression`](./10-evals-datasets-regression.md).

## Lessons

Tutorials, figures and slides for 3 lessons, written in this order with the `write-lesson` skill.

| Lesson | Title | Length | The failure to open with (suggestion) |
| :--- | :--- | :---: | :--- |
| `01-opentelemetry-genai-conventions` | Vendor-Neutral Tracing with OpenTelemetry GenAI | 4 min | The logs say “200 OK” and nothing about tokens, tools or the prompt version. |
| `02-debugging-multi-turn-agent-traces` | Debugging Multi-Turn Traces vs. Single-Span Latency | 3 min | Every single call looks fast. Only the whole trace shows the same tool being called again and again. |
| `03-rate-limits-caching-and-token-caps` | 429 Backoff, Semantic Caching & Per-User Caps | 3 min | A burst of traffic hits the provider's limit, and every client retries at the same moment. |

**Running example (suggestion):** One customer's request cost far more than the others. Find out why, then make sure it can't happen again.

## Check before writing

- The current names and stability status of the OpenTelemetry GenAI conventions.
- What each provider sends with a 429 reply.
- Whether a cached answer could reach the wrong customer. The lesson must cover this.

## Done when

- All 3 lessons meet the checklist in [the task list](../README.md) and are `in_review`.
- Read one after the other, they use the same example, names and numbers.
- The labs that build on them can start: `ts/11-otel-tracing-and-budgets-ts`, `py/11-otel-langfuse-finops-py`, `go/11-otel-collector-rate-limits-go`.
