# The Agency Ladder: Call → Chain → Router → Graph

> **Track:** Core Architecture · **Target Video Length:** 4 min · **Kind:** Concept

## Why This Matters

In December, 48 lamps came back to the shop. In November it was 32. The manager asks, "Why did returns go up in December?", and wants an answer like this every month.

A developer builds an **agent** for it: a model with four tools, in a loop, that decides for itself what to look up next. To answer, it has to:

1. Get November's returns.
2. Get December's returns.
3. Get the number of lamps sent out.
4. Stop, read 80 messages, count the reasons, and write the answer.

It can ask for the first three in one reply, but it still makes four choices, and each one can go wrong. If each is right 95% of the time, all four are right 81% of the time. Then it still has to count the reasons in 80 messages by itself.

But look at the list. Those are the steps every month. We knew them before the model did.

---

## Mental Model

There are five common ways to build with a model. Think of them as a ladder. The higher you go, the harder it is to say in advance what will happen:

![A ladder with five designs. From the bottom: a call is one model step. In a chain, code runs fixed steps. In a router, the model picks one of a few fixed paths. In a graph, code decides about branches and loops. At the top, in an agent, the model picks every step.](./figures/ladder.svg)

| Design | Who picks what happens next | In our shop |
| :--- | :--- | :--- |
| **Agent** | The model, every time | Find out what happened to one strange parcel |
| **Graph** | Code, with branches and loops | A refund that may need a second question or a person |
| **Router** | The model, once, from a short list | Is this message about a refund, a part or a parcel? |
| **Chain** | Code, always the same way | Why did returns go up? |
| **Call** | Nobody, there is one step | Read one refund message |

Start at the bottom. Go up one step when you have a case that the lower one can't do.

Anthropic gives the same advice: [find the simplest solution possible](https://www.anthropic.com/engineering/building-effective-agents), and use agents for problems where you can't predict the steps.

---

## Worked Example

### 1. Write the steps down

If you can write the steps down before you see the data, it's a chain:

```text
rows   = SELECT id, month, warehouse, message ...      # code
for row in rows:
  row.reason = read_message(row.message)               # model
counts = count rows by reason, month, warehouse        # code
answer = write_two_sentences(counts, shipped)          # model
```

The model does what only a model can do: it reads and it writes. Code fetches and counts.

### 2. Look at the counts

The shop packs its lamps in two warehouses, RTM-1 and RTM-2. We used the 80 messages from [module 2](../../../02-model-routing-economics/lessons/02-tiered-model-routing/tutorial.md), and the reasons a real model found in them. We made up the months, the warehouses and the number of lamps sent out:

| Reason | November | December | December, packed in RTM-2 |
| :--- | ---: | ---: | ---: |
| **damaged** | **4** | **14** | **11** |
| late | 7 | 6 | 4 |
| wrong_item | 4 | 6 | 2 |
| changed_mind | 8 | 10 | 5 |
| unclear | 8 | 10 | 4 |
| no valid reply | 1 | 2 | 1 |

There is the answer. Damaged lamps went from 4 to 14, and 11 of the 14 were packed in one warehouse, RTM-2. Both warehouses sent out about the same number of lamps.

Because every reading is saved, you can check it. We compared them with what a careful person reads: they agree on 72 of 80 messages. The person counts 3 and 14 damaged lamps, and the same 11 from RTM-2. So the mistakes don't change the answer.

### 3. Compare the designs

We added up what each design sends to a model. For the agent, we took the best case: it asks for everything at once and never makes a wrong turn.

| | One call with everything | Chain | Agent, best case |
| :--- | ---: | ---: | ---: |
| Model calls | 1 | 81 | 2 |
| Input tokens, in all | 3,149 | 10,645 | 3,450 |
| Longest prompt, in tokens | 3,149 | 275 | 3,310 |
| Cost, with the replies | under 1 cent | about 5 cents | under 1 cent |
| Choices about the steps | 0 | 0 | 4 |
| Who counts | The model | Code | The model |

The chain is the most expensive. It sends the reading instructions 80 times, and gets 80 replies. We used module 2's prices for a large model, $2 and $10 per million tokens.

For five cents you get short prompts, a count you can check, and the same steps every month. When a number looks wrong, you can find the message behind it.

The agent sends everything again with each call, so every wrong turn makes the bill longer. The prompt cache makes that cheaper, but not free. In a chain, there are no turns.

You could give the agent a tool that reads and counts the messages. Then code would count here too. But that tool is our chain.

### 4. Go up one step when you must

Now a customer writes to the shop. It could be about a refund, a spare part or a parcel, and each needs different steps. One chain can't do that, so add one choice:

```text
topic = choose_topic(message)      # model: refund, part, parcel or other

if topic == "refund":  run the refund steps
if topic == "part":    run the spare part search
if topic == "parcel":  look up the parcel
otherwise:             send to a person
```

This is a **router**. The model chooses, but only once and only from your list. You can test it with a list of messages and the right topic for each.

If a path needs to go back a step or wait for somebody, you have a **graph**. [The next lesson](../02-bounded-cycles-and-fanout-fanin/tutorial.md) builds one.

### 5. Go down again when you can

Sometimes you really don't know the steps, and an agent is right. Give it a limit on steps, and save the steps it takes.

Then read what you saved. If it takes the same steps nearly every time, you know them now. Write them as a chain, and keep the agent for the rest.

[Run it yourself](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/core/07-stateful-agent-orchestration/lessons/01-choosing-the-right-abstraction/data). The 80 readings are saved replies. We didn't run the last step, the one call or the agent. For those we only added up tokens, with a public tokenizer from OpenAI.

---

## Common Pitfalls

- **Choosing by the size of the job.** Eighty messages is a lot of work, but it's always the same work. What matters is whether you know the steps.
- **Letting the model count.** A model can count wrong and still sound sure. Let it label each message, and let code add up the labels.
- **A router without "other".** Some messages fit no path. If the list has no place for them, the model has to pick a wrong one.
- **Taking a framework first.** A chain is a few function calls in a row. Write it as plain code, and add a framework when you need something it gives you.

---

## Key Takeaway

> **If you can write the steps down in advance, let code run them, and let the model choose only what you can't know.**
