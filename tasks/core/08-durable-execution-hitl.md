# Core module 8: Durable Execution & Human-in-the-Loop (HITL)

**Status:** All three lessons are in review. Follows [`core/07-stateful-agent-orchestration`](./07-stateful-agent-orchestration.md).

## Lessons

Tutorials, figures and slides for 3 lessons, written in this order with the `write-lesson` skill.

| Lesson | Title | Length | The failure to open with (suggestion) |
| :--- | :--- | :---: | :--- |
| `01-checkpointing-and-crash-recovery` | Checkpointing State for Crash Recovery | 4 min | The server restarts at step seven of ten. Starting again would write to the same customers twice. |
| `02-human-in-the-loop-interrupts` | Human-in-the-Loop Approval Interrupts | 4 min | Refunds over the limit need a person, who may answer tomorrow. The program can't stand waiting until then. |
| `03-async-queues-and-background-runs` | Decoupling Slow Agent Runs onto Async Queues | 3 min | The job runs inside a web request, and the browser gives up before it finishes. |

**Running example (suggestion):** A batch of lamps had weak shades. The service must find every order, write to each customer and prepare the refunds.

## Check before writing

- The crash and the restart, by stopping a real process halfway and starting it again.
- That a step which can run twice is safe to run twice. Checkpoints alone don't give you that.

## Done when

- All 3 lessons meet the checklist in [the task list](../README.md) and are `in_review`.
- Read one after the other, they use the same example, names and numbers.
- The labs that build on them can start: `ts/08-checkpoints-queues-hitl-ts`, `py/08-durable-agents-hitl-py`, `go/08-temporal-postgres-workflows-go`.
