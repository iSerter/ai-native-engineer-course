# Core module 10: Evals, Datasets & Regression Testing

**Status:** In progress. Lessons 1 and 2 are in review. Follows [`core/08-durable-execution-hitl`](./08-durable-execution-hitl.md).

## Lessons

Tutorials, figures and slides for 3 lessons, written in this order with the `write-lesson` skill.

| Lesson | Title | Length | The failure to open with (suggestion) |
| :--- | :--- | :---: | :--- |
| `01-building-golden-datasets` | Building Golden Datasets from Real Failure Modes | 3 min | The change is tried on five friendly messages, looks fine and is shipped. The hard ones break. |
| `02-two-tier-evals-code-and-llm-judges` | Two-Tier Evals: Deterministic Checks + LLM Judges | 4 min | A model is asked to score every reply, including things one line of code could check. |
| `03-ci-regression-gates-for-prompts` | Running AI Evals in CI Before Merging Changes | 4 min | The new prompt gets more right overall but starts missing a kind of message that used to work. |

**Running example (suggestion):** The message reader from the pilot module. Someone wants to change its prompt and asks: is the new one better?

## Check before writing

- Every pass rate shown comes from a real run, with the number of cases next to it.
- How often the model judge agrees with a person on the same cases, measured.
- What a small difference means with few cases. Don't call noise an improvement.

## Done when

- All 3 lessons meet the checklist in [the task list](../README.md) and are `in_review`.
- Read one after the other, they use the same example, names and numbers.
- The labs that build on them can start: `ts/10-ci-eval-harness-ts`, `py/10-pytest-evals-and-judges-py`, `go/10-go-test-eval-runner-go`.
