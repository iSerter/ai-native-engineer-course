# JSON Schemas & Constrained Decoding

> **Track:** Core Architecture · **Target Video Length:** 4 min · **Kind:** Concept

## Why This Matters

A customer writes to the refund service:

> Please cancel the refund I asked for yesterday, my husband has fixed it.

A small model, `granite4:3b` from [the routing lesson](../../../02-model-routing-economics/lessons/02-tiered-model-routing/tutorial.md), replies:

```json
{
  "reason": "damaged",
  "evidence": "Please cancel the refund I asked for yesterday, my husband has fixed it."
}
```

The JSON is valid. The reason is on our list. The quote is really in the message. Every check passes, and the service pays a refund to someone who asked us not to.

This wasn't bad luck. We sent that model 80 test messages, many of them tricky on purpose. 79 of its replies fit the schema, and 30 of those give the wrong reason.

---

## Mental Model

A model writes one **token** at a time, a token being a word or a piece of one. At every step it gives each possible next token a score, and one of the high scores is written down.

**Constrained decoding** adds one rule to each step. Before a token is chosen, the server crosses out every token that would break the schema. The model picks from what is left. The picture shows each reason as one token, to keep it readable.

![One step of writing the reply. The model would like to write cancel_refund, but that is not in the schema, so it is crossed out. The highest score that is left is damaged. The scores are made up.](./figures/one-step.svg)

That is how a reply stays on your list. Look at what it did here. The list has no word for "cancel", so the model couldn't say that. The right answer left was `unclear`, and it wrote `damaged`. The schema allows both, and can't tell which one is true.

We can't see the scores behind the real reply, so the numbers in the picture are made up. The rule is real, and [a small script](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/core/03-structured-outputs-prompts/lessons/02-schema-contracts-and-constrained-decoding/data) runs it:

```text
Without the schema:
  {"reason": "cancel_refund", "evidence": "Please cancel the refund"}

With the schema, which crossed out cancel_refund:
  {"reason": "damaged", "evidence": "Please cancel the refund"}
```

In the script, the schema turns a true answer that our code can't read into a false one that it can.

---

## Worked Example

### 1. Know what the schema promises

| A finished reply will | It may still |
| :--- | :--- |
| be valid JSON | give the wrong reason |
| have `reason` and `evidence`, and nothing else | quote words that nobody wrote |
| use a reason from your list | pick a reason because nothing better was allowed |

The word "finished" matters. A reply that is cut off or refused comes back with status `200` and [may not match your schema](https://platform.claude.com/docs/en/build-with-claude/structured-outputs/troubleshooting). So read the JSON only if the model stopped for the normal reason.

### 2. Check the rest in your own code

This is the `check` that `call_model` has been using since [the provider lesson](../../../02-model-routing-economics/lessons/01-provider-agnostic-interfaces/tutorial.md). It runs only when the reply is complete:

```text
function check(text):
  reply = parse_json(text)
  if reply is none or not fits_schema(reply):
    return false                 # a provider without a schema mode ends up here
  return quote_in(reply.evidence, message)
```

`quote_in` is the rule from [the first lesson](../../../01-ai-native-mindset/lessons/01-probabilistic-vs-deterministic/tutorial.md): the words must be in the message, and there must be at least two of them.

Check the schema again, even if the provider enforces it. It protects you on the day a route points somewhere else, and providers have exceptions. Some Claude models, Sonnet 5 among them, [can change the capitals in a listed value](https://platform.claude.com/docs/en/build-with-claude/structured-outputs/earlier-models#enum-value-casing), so compare `reason` without looking at case.

### 3. Count what gets through

Here is what happened to the 80 replies from each model. Both ran on a laptop, and each message was sent once, at temperature 0:

![Of 80 replies from the small model, 47 are right, 30 pass every check with the wrong reason, 2 fail the quote check, and 1 was cut off.](./figures/eighty.svg)

| | Small model | Large model |
| :--- | ---: | ---: |
| Cut off, so it doesn't fit the schema | 1 | 0 |
| The quote check fails | 2 | 3 |
| Passes every check, **wrong reason** | 30 | 5 |
| Passes every check, right reason | 47 | 72 |

None of the wrong reasons was stopped. The replies that failed the quote check had the right reason, with a quote that was invented or too short. Of the 30 wrong ones, 16 said `damaged`, so they would have paid.

No schema can catch these, because nothing is wrong with their shape. Three other things help, and you have met them all: a better model, counting its mistakes [before you release a change](../01-prompts-as-versioned-code/tutorial.md), and [limits in code](../../../01-ai-native-mindset/lessons/01-probabilistic-vs-deterministic/tutorial.md) on what one wrong reply can cost.

### 4. Leave the model an honest answer

You can also make wrong answers less tempting. Read the messages your model gets wrong, and ask whether the right answer was on the list at all.

- **Add what people really write.** If your customers ask to cancel refunds, `cancel_refund` belongs on the list.
- **Keep a way out.** `unclear` lets the model say it doesn't know. But an option isn't an order. 23 of our messages were unclear, and the small model said so for four of them. The large one said so for 19.

We haven't tested whether a sixth reason would have changed the reply to our customer. A longer list is a new release, so count its mistakes as you would for any other. It also changes something else: code that has only ever seen five reasons is about to receive a sixth. That is the next lesson.

---

## Common Pitfalls

- **Using JSON mode and expecting a schema.** JSON mode promises valid JSON and [nothing about its fields](https://developers.openai.com/api/docs/guides/structured-outputs.md). Send the schema.
- **Trusting every rule you write in a schema.** Providers support different parts of the standard. OpenAI [supports `minLength` and `minimum`](https://developers.openai.com/api/docs/guides/structured-outputs.md). Anthropic [accepts `minLength` but doesn't enforce it, and returns a `400` for `minimum`](https://platform.claude.com/docs/en/build-with-claude/structured-outputs/schema-rules). Check lengths and ranges in your own code.
- **Leaving the list out of the prompt.** The schema stops wrong words. It doesn't tell the model what each reason means. The prompt does.
- **Making every field required with no way to say "nothing".** The model has to fill it, so it will. Allow `null`, or a value such as `unclear`.

---

## Key Takeaway

> **A schema limits what a model can say, not whether it is true.**
