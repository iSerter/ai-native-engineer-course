# Provider-Agnostic APIs & Local/Cloud Parity

> **Track:** Core Architecture · **Target Video Length:** 3 min · **Kind:** Concept

## Why This Matters

On 30 November 2026, Anthropic [retired Claude Sonnet 4.5](https://platform.claude.com/docs/en/about-claude/model-deprecations) on its API. Requests that name it now get a `404`.

Imagine our refund service had been built on that model. Nobody touched the code, and every ticket now goes to a person.

The repair looks like one word, so someone changes the name to the recommended replacement, Claude Sonnet 5.6:

| Change | What comes back |
| :--- | :--- |
| None | `404`: the model is gone |
| New model name | `400`: the new model [doesn't accept `temperature`](https://platform.claude.com/docs/en/models/sonnet-5-6/migration-guide) |
| Remove `temperature` | `200`, but the reply can be cut off. You can't turn this model's thinking off, and thinking counts toward our 50-token limit |

The third problem has no quick repair. Raising the limit breaks the one-second timeout we worked out earlier. Claude Sonnet 5 still lets you turn thinking off, so it is the better replacement for this job, but you only learn that by testing.

Moving to another provider would be worse. Every file that calls the model uses this provider's field names, so every file has to change.

The notice had been public for two months. The hard part was never finding out. It was that switching meant a rewrite.

---

## Mental Model

Your service should know one function, and that function should be yours. Behind it, each provider gets a small **adapter**: code that translates your request into the provider's format, and its reply back into yours.

![The refund service calls one function, call_model. Behind it, three adapters each talk to one model: Claude Sonnet 5, GPT-6 Sol and a model on your laptop.](./figures/one-socket.svg)

An adapter is worth having because providers disagree on almost every name:

| What we need | Anthropic Messages | OpenAI Responses | Ollama chat |
| :--- | :--- | :--- | :--- |
| Instructions | `system` | `instructions` | a `system` message |
| Output limit | `max_tokens` | `max_output_tokens` | `options.num_predict` |
| Reply schema | `output_config.format` | `text.format` | `format` |
| Thinking off | `thinking.type: disabled` | `reasoning.effort: none` | `think: false` |
| "I was cut off" | `stop_reason: max_tokens` | `status: incomplete` | `done_reason: length` |

The last row matters most. Miss it, and half a reply looks like a whole one.

---

## Worked Example

### 1. Decide what every adapter hands back

The lessons so far have used `call_model` without looking inside. Behind it, every adapter returns the same few things, whatever the provider calls them:

```text
text          the reply
end           "complete", "cut_off", "declined" or "unusable"
tokens_in     what we paid to send
tokens_out    what we paid to receive

or an error, with its status code or "timeout"
```

It is short on purpose. It holds what the refund service needs, not everything a provider offers.

### 2. Write one adapter per provider

```text
function anthropic(route, instructions, message, schema):
  reply = post("/v1/messages", timeout = route.timeout_ms, {
    model: route.model,
    system: instructions,
    messages: [{ role: "user", content: message }],
    max_tokens: route.max_output,
    thinking: { type: route.thinking },
    output_config: { format: { type: "json_schema", schema: schema } }
  })                       # raises an error for a timeout or any 4xx or 5xx
  return {
    text: join the text blocks in reply.content,
    end:  "complete" if reply.stop_reason is "end_turn"
          "cut_off"  if it is "max_tokens"
          "declined" if it is "refusal"
          "unusable" for anything else,
    tokens_in:  reply.usage.input_tokens,
    tokens_out: reply.usage.output_tokens
  }
```

This is the only place that knows the words `stop_reason` and `output_config`. What differs between models, such as thinking and time limits, comes in with the route:

```yaml
refund_reason:
  routes:
    - adapter: anthropic
      model: claude-sonnet-5
      thinking: disabled
      max_output: 50
      timeout_ms: 1000
    - adapter: openai
      model: gpt-6-sol
      thinking: none
      max_output: 50
      timeout_ms: 1000
```

### 3. Give the second attempt to someone else

```text
function call_model(routes, instructions, message, schema, check):
  for route in routes:
    try:
      reply = adapters[route.adapter](route, instructions, message, schema)
    on error:
      record(route, error)     # alerts someone, if the table below says so
      continue
    if reply.end is "complete" and check(reply.text):
      return reply
    record(route, reply.end)
  return none                  # the ticket goes to a person
```

In [the budgets lesson](../../../01-ai-native-mindset/lessons/02-latency-token-reliability-budgets/tutorial.md) we had time for two attempts of 1,000 ms each. This loop is those two attempts. It replaces the retry from that lesson and doesn't add to it: keep both, and a bad day means four calls and a missed deadline. `check` is inside the loop for the same reason. A cut-off reply, a refusal and an invented quote each use up one attempt.

Trying the same provider again helps when you were unlucky. Trying another one also helps when the first is down.

Falling back has one danger. It works so well that nobody notices. Say your key is revoked: customers see no problem, and for months you pay the second provider while you believe you are using the first. So always try the next route, and decide who has to know:

| Error | What it can mean | Alert someone |
| :--- | :--- | :--- |
| Timeout, `5xx` | The provider is slow or broken | If it lasts |
| `429` | Too many requests, or [no credit left](https://developers.openai.com/api/docs/guides/error-codes.md) | If it lasts |
| `400` | A setting this model rejects, or [a spend limit you set](https://platform.claude.com/docs/en/api/errors) | At once |
| `401`, `403`, `404` | Our key, our access, or a retired model | At once |

### 4. Test the next model before you need it

You need two kinds of test:

- **The adapter, with saved replies.** Feed each adapter a complete reply, one that was cut off, an error and, if the provider has one, a refusal. All of them must come out in your format. No model is needed, so these run on every commit.
- **The model, with real messages.** Send the same labelled messages to each model, and count the right answers.

We ran the second test on a small model on a laptop, `granite4:3b` in Ollama. We wrote 40 customer messages with the right reason for each: 20 simple ones and 20 that take some care. Each was sent once, with the temperature at 0.

| `granite4:3b`, 40 messages | Result |
| :--- | ---: |
| Replies in the right shape | 39 |
| Replies cut off at 50 tokens | 1 |
| Right reason, simple messages | 18 of 20 |
| Right reason, harder messages | 10 of 20 |

The refund service needed no changes to use it, only a new route. That route needs a longer timeout, because on our laptop many replies took more than a second.

The code path is the same on the laptop and in the cloud, and that is what **local/cloud parity** gives you: you can build and test everything around the model offline, for free. It doesn't give you the same answers. This model got 12 of 40 messages wrong or unfinished, so it isn't ready to replace the one in production.

Now a retirement notice is a small job. Add a route, teach the adapter any new setting, run both tests and compare the counts. The refund service never finds out.

---

## Common Pitfalls

- **Treating "OpenAI-compatible" as "the same".** Many providers accept OpenAI's format, which is handy for trying a model. Read what gets lost. Anthropic says its version is [mainly for testing](https://platform.claude.com/docs/en/cli-sdks-libraries/libraries/openai-sdk), has no prompt caching, and ignores most fields it doesn't support without an error.
- **Building an interface for everything.** You don't need every feature of every provider. Add a field when your service uses it.
- **Sharing one prompt and never measuring it.** A prompt tuned for one model may do worse on another. Count again for each model, and let a route have its own prompt if it needs one.
- **Forgetting that a fallback sends data to another company.** Customer messages now go to a second provider. Check your contract and privacy terms before you add the route.

---

## Key Takeaway

> **Make changing models a test run, not a rewrite.**
