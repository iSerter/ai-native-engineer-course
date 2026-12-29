# Core module 2: Model Routing & Inference Economics

**Status:** Lessons 1 and 2 are in review; lesson 3 is being written. Follows the [pilot module](../01-pilot-module.md).

## Lessons

Tutorials, figures and slides for 3 lessons, written in this order with the `write-lesson` skill.

| Lesson | Title | Length | The failure to open with (suggestion) |
| :--- | :--- | :---: | :--- |
| `01-provider-agnostic-interfaces` | Provider-Agnostic APIs & Local/Cloud Parity | 3 min | The only provider has an outage, and its message format is written into every file. |
| `02-tiered-model-routing` | Tiered Model Routing (Small vs. Frontier) | 4 min | Every message goes to the largest model, including “where is my refund?”. The bill grows and the answers don't improve. |
| `03-context-windows-and-prompt-caching` | Context Windows, Truncation & Prompt Caching | 3 min | A long conversation no longer fits, and the start of it, with the order number, is dropped without an error. |

**Running example (suggestion):** The refund service now reads thousands of messages a day. Most say one simple thing. A few are long, angry and unclear.

## Check before writing

- Current model names and prices, and how cached input is priced, from each provider's own page.
- How Ollama behaves when a prompt is longer than its context window, tested locally.
- Lesson 2 of the pilot module, so its prices and token counts still agree.

## Done when

- All 3 lessons meet the checklist in [the task list](../README.md) and are `in_review`.
- Read one after the other, they use the same example, names and numbers.
- The labs that build on them can start: `ts/02-provider-agnostic-router`, `py/02-litellm-and-local-routing`, `go/02-multi-provider-client`.
