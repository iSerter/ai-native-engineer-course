# Core module 7: Stateful Workflows & Agent Orchestration

**Status:** In progress. Lesson 1 is in review; lesson 2 is being written. Follows [`core/06-context-engineering-rag`](./06-context-engineering-rag.md).

## Lessons

Tutorials, figures and slides for 3 lessons, written in this order with the `write-lesson` skill.

| Lesson | Title | Length | The failure to open with (suggestion) |
| :--- | :--- | :---: | :--- |
| `01-choosing-the-right-abstraction` | The Agency Ladder: Call → Chain → Router → Graph | 4 min | An agent that picks its own steps is built for a job that needed three fixed ones. |
| `02-bounded-cycles-and-fanout-fanin` | Fan-Out/Fan-In Parallelism & Bounded Cycles | 4 min | A write, criticise, rewrite loop never agrees with itself and runs until someone notices the bill. |
| `03-typed-shared-state-vs-message-arrays` | Typed Shared State vs. Raw Message Arrays | 3 min | Step six needs an order count that is buried in a list of forty messages. |

**Running example (suggestion):** The shop asks: why did lamp returns go up this month? Answering takes orders, messages and delivery records.

## Check before writing

- Any framework named in the text still works the way it is described.
- How many calls and tokens each design uses, counted by a script. Use pilot lesson 2's way of counting.

## Done when

- All 3 lessons meet the checklist in [the task list](../README.md) and are `in_review`.
- Read one after the other, they use the same example, names and numbers.
- The labs that build on them can start: `ts/07-graphs-and-workflows-ts`, `py/07-multi-agent-graphs-py`, `go/07-bounded-fsm-goroutines-go`.
