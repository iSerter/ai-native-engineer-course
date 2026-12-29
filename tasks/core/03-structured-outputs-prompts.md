# Core module 3: Structured Outputs & Prompts as Code

**Status:** Lessons 1 and 2 are in review; lesson 3 is being written. Follows [`core/02-model-routing-economics`](./02-model-routing-economics.md).

## Lessons

Tutorials, figures and slides for 3 lessons, written in this order with the `write-lesson` skill.

| Lesson | Title | Length | The failure to open with (suggestion) |
| :--- | :--- | :---: | :--- |
| `01-prompts-as-versioned-code` | Treating Prompts as Versioned Code Assets | 3 min | Someone improves the prompt in a dashboard on Friday. On Monday nobody can say what changed or put it back. |
| `02-schema-contracts-and-constrained-decoding` | JSON Schemas & Constrained Decoding | 4 min | The model must pick a reason from the list. Show how it is kept to the list, and that a value from the list can still be the wrong one. |
| `03-schema-drift-and-repair-loops` | Handling Schema Drift & Self-Healing Validation | 3 min | A new reason, `missing_part`, is added to the prompt. The code that reads the reply has never heard of it. |

**Running example (suggestion):** The `reason` and `evidence` reply from the pilot module, as the shop's needs change around it.

## Check before writing

- What each provider's structured output mode guarantees, which schema features it supports, and what it does on a refusal or a cut-off reply.
- Pilot lesson 1, which already teaches that a valid shape isn't a right answer. Build on it, don't repeat it.

## Done when

- All 3 lessons meet the checklist in [the task list](../README.md) and are `in_review`.
- Read one after the other, they use the same example, names and numbers.
- The labs that build on them can start: `ts/03-zod-contracts-and-retries`, `py/03-pydantic-extraction-pipelines`, `go/03-typed-json-schema-validators`.
