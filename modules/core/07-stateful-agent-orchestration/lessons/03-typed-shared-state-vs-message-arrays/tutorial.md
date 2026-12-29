# Typed Shared State vs. Raw Message Arrays

> **Track:** Core Architecture · **Target Video Length:** 3 min · **Kind:** Concept

## Why This Matters

Suppose we build the report on returns like a chat: all steps share one list of messages. Then it has a bad day. The model writes a wrong number three times, our check rejects it three times, and the report goes out without a text, as planned in [the last lesson](../02-bounded-cycles-and-fanout-fanin/tutorial.md). Only the table and a subject line are left:

> 15 lamps arrived damaged in December

The table says 14. Where does the 15 come from?

Each step adds a message to the list, and the next ones look there for what they need. The step that writes the subject takes the last message with "in December" in it. That message is the third draft, with the number that our check rejected.

---

## Mental Model

A list of messages says **what was said**, in order. A report needs to know **what is true now**.

![On the left, a list of 13 messages. The right count is in message 6, and the rejected drafts with 15 are in messages 8, 10 and 12. On the right, named fields: counts, with 14, and draft, with 15 and marked as wrong.](./figures/list-or-fields.svg)

So keep the job's **state** in named fields, each with a type. There is one place for the counts and another for the draft. No step has to search, and a draft can't be mistaken for a count.

---

## Worked Example

### 1. Name the fields

Write down everything the job has to remember:

```text
state:
  question   text
  returns    list of rows
  shipped    lamps sent out, by month and warehouse
  readings   reason for each return, by id
  counts     returns by reason, month and warehouse
  draft      text, or none
  wrong      list of problems with the draft
  rounds     number
  subject    text
```

### 2. Say who reads and writes each one

| Step | Reads | Writes |
| :--- | :--- | :--- |
| Get | | returns, shipped |
| Read | returns | readings |
| Count | returns, readings | counts |
| Write | question, counts, shipped, draft, wrong, rounds | draft, rounds |
| Check | draft, counts, shipped | wrong |
| Subject | counts | subject |

The model writes to two fields only: `readings` and `draft`. The numbers come from `counts` and `shipped`, and only code writes those. The subject step doesn't get the draft at all.

### 3. Let code enforce it

One small function runs every step:

```text
function run_step(state, step):
  input   = a copy of the fields that step reads
  changes = step.run(input)
  require changes has every field that step writes, and no others
  for field, value in changes:
    require value has the type of field
    state[field] = value
```

We broke some steps on purpose. When the write step returned `counts`, the job stopped with "write may not write counts". When the check forgot to return `wrong`, it stopped too. Without that rule, the old empty list would have let the wrong draft through.

The copy matters as well. Without it, a step could change the real counts while it reads them. For the types, use a full schema, as in [module 3](../../../03-structured-outputs-prompts/lessons/02-schema-contracts-and-constrained-decoding/tutorial.md).

### 4. Build each prompt from fields

With a list, the easy thing is to send all of it to the model every time. With fields, each step picks what it needs. For the third draft, the writer gets the question, five numbers, its last draft and what is wrong with it:

| | List of messages | Named fields |
| :--- | ---: | ---: |
| Subject line | 15 damaged | 14 damaged |
| Prompt for the third draft | 3,780 tokens | 130 tokens |

Most of the 3,780 tokens are the 80 messages from customers. The writer doesn't need them, because the counts are done.

### 5. Say how a field is merged

In the last lesson, ten workers read messages at the same time. All of them write to `readings`. With `state[field] = value`, each one replaces the whole field, and only the last one is kept. So give that field its own rule:

```text
state.readings = old readings + new readings, by id
```

| How `readings` is written | Results left |
| :--- | ---: |
| Each worker replaces the field | 8 of 80 |
| Each worker adds its own, by id | 80 of 80 |

Every field that several steps write at the same time needs a rule for merging. Frameworks have a name for it. In LangGraph it's a [reducer](https://docs.langchain.com/oss/python/langgraph/graph-api#reducers). Without one, LangGraph [stops with an error](https://docs.langchain.com/oss/python/langgraph/errors/INVALID_CONCURRENT_GRAPH_UPDATE) when two steps write the same field at once. In your own code, nothing stops it.

### 6. Keep the list where it belongs

If a customer talks with a model, the messages are part of the state. Put them in a field called `chat`, next to the others. The model reads the chat to understand the customer. Your code reads the order number and the amount from their own fields.

[Run it yourself](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/core/07-stateful-agent-orchestration/lessons/03-typed-shared-state-vs-message-arrays/data). We wrote the rule that searches the list, and the writer is a stand-in that makes the same mistake every time. We counted tokens with a public tokenizer from OpenAI.

---

## Common Pitfalls

- **One field called `data`.** If everything goes in there, you have the list again. Give each fact its own name.
- **Saving the same fact twice.** Don't save `damaged_total` next to `counts`. One day they will disagree. Work it out when you need it.
- **Putting live things in the state.** Keep to text, numbers, lists and objects. Then you can save the state after each step and continue after a crash, which is what the next module does. A database connection can't be saved.
- **Changing a field while a job is running.** A job saved yesterday has yesterday's fields. First teach every step to live without the new field, then start to write it. It's the same order as for [schemas in module 3](../../../03-structured-outputs-prompts/lessons/03-schema-drift-and-repair-loops/tutorial.md).

---

## Key Takeaway

> **Give every fact of a job its own named field, and let each step read and write only the fields it needs.**
