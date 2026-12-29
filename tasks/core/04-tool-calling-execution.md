# Core module 4: Tool Calling & Function Execution

**Status:** In progress. Lessons 1 and 2 are in review; lesson 3 is being written. Follows [`core/03-structured-outputs-prompts`](./03-structured-outputs-prompts.md).

## Lessons

Tutorials, figures and slides for 3 lessons, written in this order with the `write-lesson` skill.

| Lesson | Title | Length | The failure to open with (suggestion) |
| :--- | :--- | :---: | :--- |
| `01-designing-atomic-tool-contracts` | Designing Clean, Atomic Tool Interfaces | 3 min | One tool, `manage_order(action, data)`, does everything, and the model fills it in wrongly. |
| `02-parallel-tools-and-idempotency` | Parallel Tool Execution & Idempotency | 4 min | The model asks for the same refund twice in one reply, and both calls run. |
| `03-recoverable-errors-and-dry-runs` | Recoverable Tool Errors & Read/Write Separation | 3 min | A tool fails and returns a stack trace. The model can't tell what to change, so it tries the same thing again. |

**Running example (suggestion):** The model may now ask for tools: find an order, check a delivery, prepare a refund.

## Check before writing

- Each provider's current format for tools, parallel calls and tool errors.
- Pilot lesson 3, which already uses the idempotency key `refund:1043`.

## Done when

- All 3 lessons meet the checklist in [the task list](../README.md) and are `in_review`.
- Read one after the other, they use the same example, names and numbers.
- The labs that build on them can start: `ts/04-safe-tool-registry-ts`, `py/04-typed-tools-and-dry-runs`, `go/04-concurrent-tool-executor`.
