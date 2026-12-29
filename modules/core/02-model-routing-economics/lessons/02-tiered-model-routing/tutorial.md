# Tiered Model Routing (Small vs. Frontier)

> **Track:** Core Architecture · **Target Video Length:** 4 min · **Kind:** Concept

## Why This Matters

Every message to the refund service goes to a large model, even "Lamp arrived smashed. Refund please." A small model can surely read that, and it costs a twentieth of the price.

So we tried one on 40 test messages: `granite4:3b`, a small open model. At cloud prices that saves two cents. It also approved five refunds that should have gone to a person first. This is one of them:

> Is it supposed to look like this? I've attached a photo.

```json
{ "reason": "damaged", "evidence": "Is it supposed to look like this? I've attached a photo." }
```

The shape is right and the quote is real, so it passes every check. If each of those orders is an $89 lamp, we saved two cents and paid out $445 too soon.

A larger model approved none of the five. But using it for everything means paying twenty times as much for messages the small one can read.

---

## Mental Model

Providers sell models in **tiers**. The best ones are often called frontier models. Our two are a small tier and a large one:

| Tier | Examples | Input, per million tokens | Output, per million tokens |
| :--- | :--- | ---: | ---: |
| Small | [Claude Haiku 5.5](https://platform.claude.com/docs/en/about-claude/pricing), [GPT-6 Luna](https://developers.openai.com/api/docs/pricing.md) | $0.10 | $0.50 |
| Large | Claude Sonnet 5, GPT-6 Sol | $2 | $10 |

Those are December 2026 prices. **Routing** means choosing the tier for each message.

The obvious way is to ask how hard the message is. That is difficult to know before you have read it, and it is the wrong question. Ask what a mistake would cost.

![The small model reads every message. Code looks at the reply. If a mistake would cost little, the reply is kept. If the reply says damaged, or a check failed, the large model reads the message again before any refund.](./figures/two-tiers.svg)

In our service only one reason pays money: `damaged`. If the small model wrongly says `late`, the ticket goes to a person, who sees the message and puts it right. If it wrongly says `damaged`, the money is gone.

---

## Worked Example

### 1. Collect messages and answers

We wrote 40 customer messages and the right reason for each, and sent them once to each model.

We ran this on a laptop with two open models: `granite4:3b` as the small one and `gemma4:12b-it-qat` as the large one. They stand in for the two tiers, and the costs below apply the cloud prices to our token counts. We haven't tested the cloud models here, so copy the method and not the results.

### 2. Write down some rules

Each rule decides which messages the large model reads again:

- **Unsure:** a check failed, or the small model said `unclear`.
- **Long:** the message has more than 20 words.
- **Costly:** a check failed, or the small model said `damaged`.

### 3. Try them on messages they haven't seen

A rule can fit your test messages by luck. So after choosing the rules we wrote 40 new messages, and ran everything once more.

| Rule | Sent up, of 80 | Wrong refunds, first 40 | Wrong refunds, new 40 | Genuine refunds paid, of 17 | Cost per 100,000 |
| :--- | ---: | ---: | ---: | ---: | ---: |
| Small model only | 0 | 5 | 11 | 15 | $3 |
| Unsure | 6 | 5 | 11 | 15 | $7 |
| Long | 25 | 2 | 7 | 16 | $23 |
| **Costly** | 34 | **0** | **1** | 15 | $29 |
| Large model only | 80 | 0 | 1 | 17 | $61 |

You can [read all 80 messages and replies](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/core/02-model-routing-economics/lessons/02-tiered-model-routing/data), and run the script that makes this table.

**Unsure changed nothing.** It rereads the replies that were never going to pay. The expensive mistakes sound sure. 23 of the 80 messages were unclear, and this small model said so for four of them.

**Long looked good until the new messages arrived.** It cut wrong refunds from five to two, then let seven through. In our first 40, most of the tricky messages happened to be long. "See the pictures. I think they speak for themselves." has nine words.

**Costly stopped the wrong refunds as well as the large model did, for half the price.** It rereads exactly the replies that move money.

### 4. Put the rule in code

```text
function read_message(message):
  reading = read_with(small, message)
  if reading is none or reading.reason == "damaged":
    reading = read_with(large, message)
  return reading               # none goes to a person

function read_with(route, message):
  reply = call_model([route], instructions, message, schema, check)
  return parse_json(reply.text) if reply else none
```

`call_model` is the function from [the last lesson](../01-provider-agnostic-interfaces/tutorial.md), and each tier is a route. Turn thinking off on both, or it uses up the 50 tokens we allow for a reply. When the two models disagree, the large one wins.

Watch the clock. [The budgets lesson](../../../01-ai-native-mindset/lessons/02-latency-token-reliability-budgets/tutorial.md) left room for two attempts, and a message that is sent up has used both. If the large model is down, the ticket goes to a person.

### 5. Count the other mistake too

Look at the column of genuine refunds again. The large model paid all 17. Our rule paid 15.

The two it missed were damaged lamps that the small model read as `wrong_item`. That reply pays nothing, so nobody read it again, and both tickets went to a person. No money was lost, but somebody has to handle them. For 100,000 messages:

| | Large model only | Costly |
| :--- | ---: | ---: |
| Model bill | $61 | $29 |
| Extra tickets for people | 0 | 2,500 |

The rule saves $32 and creates 2,500 tickets. Unless a person can handle one for about a cent, the large model is the cheaper choice. Our test messages are tricky on purpose, so real traffic should do better, but it would have to do very much better.

So for this service, with these two models, we use the large one for everything.

Routing pays when the small model's mistakes are rare or cheap. A better small model could change our answer, and so could a job where a wrong reply costs almost nothing, such as suggesting a tag. The method stays the same: write down each kind of mistake, give it a price, and add it to the bill.

---

## Common Pitfalls

- **Asking the model whether it needs help.** Its answer is more generated text, like the confidence score in [lesson 1](../../../01-ai-native-mindset/lessons/01-probabilistic-vs-deterministic/tutorial.md). Decide from what the reply would cause.
- **Looking only at the share it gets right.** `Long` got 59 of 80 right and `Costly` got 63. That hides nine wrong refunds against one. Count each kind of mistake on its own.
- **Testing a rule on the messages you built it from.** Keep some back, or write new ones. Real messages from your own customers are better than either.
- **Never measuring again.** A new model, a new prompt or a busy season changes the numbers. Watch how many messages are sent up. If that share moves, run the test again.

---

## Key Takeaway

> **Choose the model by what a mistake would cost.**
