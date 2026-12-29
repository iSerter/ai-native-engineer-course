# Context Budgeting, Deduplication & Tool Pruning

> **Track:** Core Architecture · **Target Video Length:** 3 min · **Kind:** Concept

## Why This Matters

A customer's new lamp arrived with a broken glass shade. After ten short messages, they have chosen to keep the lamp and get a new shade for free. Then they ask, "My Arden is broken. Which shade do I need?"

By now, our code has collected this for the prompt:

| Part | Tokens |
| :--- | ---: |
| Instructions | 49 |
| The order, from a tool | 497 |
| The parcel, from a tool | 517 |
| Texts from three searches | 1,152 |
| The chat | 192 |
| The new question | 13 |
| **Total** | **2,420** |

About 119 of these tokens would be enough to answer: which lamp it is, what was agreed, and the two shades that fit.

Nobody decided to send the rest. The tools return everything they know, and each search adds ten more texts. Nothing ever takes anything out.

---

## Mental Model

More context isn't free, even when it fits. You pay for every token, and Anthropic's documentation says that [accuracy and recall degrade as the token count grows](https://platform.claude.com/docs/en/build-with-claude/context-windows). A [test of 18 models](https://www.trychroma.com/research/context-rot) also found that they get less reliable with longer inputs, even on simple tasks.

So treat the prompt like a suitcase with compartments. Each part has a **limit**, and your code decides what goes in:

![Everything we had is 2,420 tokens: 1,014 from tools, 1,152 from searches, 192 of chat and 62 for the instructions and the question. What we send is 538 tokens.](./figures/budget.svg)

---

## Worked Example

### 1. Shorten what tools return

`get_order` returns the whole order: payment details, warehouse, image links, tax. Our question needs one line of it:

```text
Order 1043: 1 Arden desk lamp, 2026. Delivered 2026-12-24 14:02.
```

That is 28 tokens instead of 497. The ten parcel scans aren't needed at all, because the order already has the delivery time.

Do this in the tool itself, with ordinary code. Keep the full result in your logs, and let the model call another tool if it needs more.

### 2. Keep decisions, not the talk about them

Some things must not get lost, however long the chat gets. Your code saves them as facts:

```text
Order 1043: 1 Arden desk lamp, 2026. Delivered 2026-12-24 14:02.
Damage: glass shade broken on arrival. Within 30 days,
  so a refund or a free replacement part is allowed.
The customer chose: keep the lamp, get a new shade for free.
```

The first two lines come from the order and from checks in your code. For the last one, the model calls a tool such as `choose_remedy`, and your code checks that this customer may have it before it saves the choice.

These lines matter here. The newest search finds a shade for "$24", and the page that says a replacement is free is only in tenth place. If we keep the best five texts and nothing else, the price is there and the promise is gone.

### 3. Send each text once

The three searches returned 30 texts, but only 20 different ones. "Broken glass" is in all three. Removing the copies saves 385 tokens:

```text
texts = remove_copies(texts, by: id)
```

For this question we go further. The first two searches answered older questions, and their results are now in the facts. So we send only the best five texts of the newest search.

### 4. Give each part a limit

In [module 1](../../../01-ai-native-mindset/lessons/02-latency-token-reliability-budgets/tutorial.md) we gave the refund call 1,000 input tokens. We take the same limit for this chat, and divide it:

| Part, in this order | Limit | Used | If it doesn't fit |
| :--- | ---: | ---: | :--- |
| Instructions | 100 | 49 | Stop: a mistake in our code |
| Facts and decisions | 150 | 67 | Stop: a mistake in our code |
| The chat | 300 | 192 | Drop the older half |
| Texts | 300 | 217 | Skip whole texts that don't fit |
| The new question | 150 | 13 | Ask for a shorter message |
| **Total** | **1,000** | **538** | |

```text
function build_prompt(facts, chat, texts, question):
  require count(INSTRUCTIONS) <= 100
  require count(facts) <= 150
  require count(question) <= 150
  while count(chat.messages from chat.start) > 300:
    require more than one exchange is left
    chat.start = halfway to the end, at a customer message
  save chat.start                        # for the next request
  chosen = []
  for text in the best 5 of texts, without copies:
    if count(chosen + text) <= 300: add text to chosen
  return [INSTRUCTIONS, facts, chat.messages from chat.start,
          chosen, question]
```

The last column is the important one. Decide now what gives way when a part is full, or something else will decide for you.

We made the chat ten times longer and built the prompt again. It had 574 tokens, and the facts were still there. A chat that long takes 50 requests, and its start moved in only 11 of them.

### 5. Watch the numbers

Save the tokens of each part with every request, not only the total. When the total goes up, you see at once which part did it.

[Run it yourself](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/core/06-context-engineering-rag/lessons/04-context-budgeting-and-memory-pruning/data). We made up the chat, the tool results and the facts, and the searches are real. We counted with a public tokenizer from OpenAI, so other models will give slightly different numbers. We didn't measure how much better the answers get. Test that with your own questions.

---

## Common Pitfalls

- **Letting a model's summary hold the facts.** Providers can [summarize old messages](https://platform.claude.com/docs/en/build-with-claude/compaction) for you. That helps in long chats, but a summary can leave something out. Order numbers, amounts and decisions belong in your facts.
- **Cutting a text in the middle.** Half a text can say something else. Put it in whole, or leave it out.
- **Removing a little on every request.** Each change makes the [prompt cache](../../../02-model-routing-economics/lessons/03-context-windows-and-prompt-caching/tutorial.md) useless from that point on. Our prompt is too short to be cached at all. With tools and longer instructions yours may not be, so remove a lot at once, keep the texts after the chat, and set the cache breakpoint at the end of the chat.
- **Forgetting the tools themselves.** Their names, descriptions and schemas also count as input. Our numbers leave them out, so add them to your own budget.

---

## Key Takeaway

> **Give each part of the prompt a token limit, and fill it with only what this question needs.**
