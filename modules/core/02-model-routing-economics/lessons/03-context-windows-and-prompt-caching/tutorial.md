# Context Windows, Truncation & Prompt Caching

> **Track:** Core Architecture · **Target Video Length:** 3 min · **Kind:** Concept

## Why This Matters

The lamp shop now has a support chat. A customer opens with this:

> Hi, my order number is 1043 and my desk lamp arrived with a cracked shade.

They talk about the parcel, the glass and a pick-up day. Their 17th message is:

> A refund, please. Which order number do you have for me? Reply with the number only, or say you don't have it.

The model answers:

> The order number is 123456.

There is no order 123456. The model could have said it didn't know, but it made one up. And nothing failed: the response was `200` and the reply was complete. One message earlier, the same question got the right answer.

The chat had grown a little too long. To make it fit, the server dropped the oldest messages, including the one with the order number, and didn't say so.

---

## Mental Model

A model remembers nothing between requests. Your code sends the whole prompt every time: the instructions, the chat so far and the new message. The **context window** is the most tokens a model can take in and write for one request.

Ours was 4,096 tokens, on a small model in Ollama. The policy and product list took about 2,800 of them.

![At the 16th customer message the whole prompt is 4,051 tokens and fits. At the 17th it needs 4,129 tokens, and the first message, with order number 1043, is dropped without an error.](./figures/falls-off.svg)

What happens when a prompt doesn't fit depends on where you send it:

| Where | What happens |
| :--- | :--- |
| Ollama's chat API | Drops the oldest messages and answers `200` (tested with version 0.40.25) |
| Anthropic Messages | [Returns a `400`](https://platform.claude.com/docs/en/build-with-claude/context-windows) |
| OpenAI Responses | [Returns a `400`](https://developers.openai.com/api/reference/resources/responses/methods/create), or drops the oldest items if you set `truncation: auto` |
| Your own code | Whatever you wrote, such as "keep the last 20 messages" |

Many cloud models take a million tokens, so you may never reach that limit. You can still lose the order number the same way, because most chat code trims old messages to save money.

So don't leave it to chance. You decide what goes into every prompt, and in what order.

---

## Worked Example

### 1. Keep the facts out of the chat

The order number shouldn't live in a message that can be dropped. Your service already knows it, so write it into every prompt:

```text
This customer
- Order number: 1043
- Item: desk lamp, shade cracked
- Wants: a refund
```

We dropped the older half of the chat, first message included, and asked again:

| Prompt | Answer |
| :--- | :--- |
| Half the chat | "The order number is 123456." |
| Half the chat, plus the facts | "I have the order number 1043." |

Those lines cost 26 tokens.

They help, but they are no guarantee. In a later test, two of three replies were "I don't have the order number", with the number in the prompt. So when it is time to pay, your code uses the order number it already has, never the one in a reply.

### 2. Put what changes last

Providers can reuse the start of a prompt they have just read. This is **prompt caching**. It only works while the start is exactly the same: reuse stops at the first token that differs.

One small line can ruin it. We sent the same chat several times with the current time in it, once at the start of the prompt and once at the end:

![With the time at the start, 18 tokens are reused and reading the prompt takes about 11 seconds. With the time at the end, 3,528 tokens are reused and it takes 0.2 seconds.](./figures/same-start.svg)

Same words, same length, same laptop. So sort the prompt by how often each part changes:

| Part | Changes |
| :--- | :--- |
| 1. Policy and products | When you edit them |
| 2. Facts about this customer | Rarely during a chat |
| 3. The chat | Grows at the end |
| 4. The time, and the new message | Every request |

### 3. See what it saves

In the cloud you save money as well as time. With Claude Sonnet 5 or GPT-6 Sol, reading a token from the cache costs a tenth of the normal input price, and writing one costs 1.25 times the normal price ([Anthropic](https://platform.claude.com/docs/en/build-with-claude/prompt-caching), [OpenAI](https://developers.openai.com/api/docs/guides/prompt-caching.md)).

We added up the input for the last 16 requests of this chat, at $2 per million tokens:

| | Input cost |
| :--- | ---: |
| Without caching | 11.2 cents |
| With caching | 2.1 cents |
| With caching, but nothing ever matches | 14.0 cents |

The last row is easy to get by accident. Ollama compares your prompt with the last one token by token. These two providers only look for prompts they saved, and by default they save up to the end of the newest message. Ours begins with the time. If your chat history keeps that message without the time, the saved prompt never comes back, and you pay the higher writing price on every request.

So save each message exactly as you sent it, time included. Then every prompt starts with the whole of the one before.

Three more rules decide whether you get the low price:

- **Length.** Both models need at least 1,024 tokens. The short prompt from the last two lessons is far below that, so it is never cached, and nothing tells you.
- **Time.** The cache expires. The default is 5 minutes without use at Anthropic, and at least 30 at OpenAI. Our sum assumes that each message arrives in time.
- **Asking.** OpenAI caches automatically. Anthropic needs one `cache_control` field at the top of the request.

Check that it works by saving the number of reused tokens with every request. It is `cache_read_input_tokens` at Anthropic, and `cached_tokens` at OpenAI.

### 4. When you must drop messages, drop many

```text
function build_prompt(chat, new_message):
  prompt = [
    POLICY_AND_PRODUCTS,             # the same for every customer
    facts(chat),                     # order number, item, what they want
    ...chat.messages from chat.start,
    new_message                      # the time, then the customer's words
  ]
  if count_tokens(prompt) + MAX_OUTPUT <= WINDOW:
    return prompt
  if chat.start is the end of chat.messages:
    return none                      # nothing left to drop: a person takes over
  chat.start = halfway to the end, rounded up to the next customer message
  return build_prompt(chat, new_message)
```

After the reply, add `new_message` and the reply to `chat.messages`, unchanged.

It would be simpler to drop one old message each time. But then the chat starts at a different place in every request, and reuse stops right after the facts. In our test that reused about 2,800 tokens each time. Dropping half once reused about 3,500 on the requests that followed. In the cloud, with the default settings, dropping one each time would reuse nothing.

`MAX_OUTPUT` is there because the reply has to fit in the window too.

You can [run these measurements yourself](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/core/02-model-routing-economics/lessons/03-context-windows-and-prompt-caching/data). The token counts should match ours. The times depend on your machine and what else it is doing, and a small model's wording can vary.

---

## Common Pitfalls

- **Trusting a `200`.** It doesn't mean the model saw your whole prompt. Count the tokens before you send, and compare with the count that comes back.
- **Leaving Ollama's window at its default.** It [depends on your graphics memory](https://docs.ollama.com/context-length) and can be as small as 4,096 tokens. [Set `num_ctx`](https://docs.ollama.com/faq) yourself, or a prompt that works in the cloud may be cut on your laptop.
- **Changing the start without noticing.** A user's name, a request ID or a product list in random order near the top has the same effect as the time.
- **Filling a large window because you can.** Every token is sent, and paid for, on every request. Send what this question needs.

---

## Key Takeaway

> **Decide what goes into every prompt, and in what order.**
