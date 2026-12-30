# Lab: Tiered Model Router & Explicit Context Window Guards

> **Track:** TypeScript Full-Stack · **Target Video Length:** 4 min · **Kind:** Lab

## Why This Matters

Mia asks Atlas Workspace who pays when a customer sends back a lamp that works fine. The answer is in the refund policy: the buyer does.

We sent this question to Claude Haiku 5.5 with all twelve documents of her team. Then we sent it with only the first seven, as if some code had shortened the list to make it fit:

| Documents in the prompt | Replies that find the rule |
| :--- | ---: |
| All 12 | 10 of 10 |
| The first 7 | 0 of 10 |

The ten short replies look fine. They have the right shape, and they list what is missing, such as "The company's return policy or refund terms for lamps that work fine".

But there is a policy. It was document number eight. The model couldn't know that, and nobody told Mia.

---

## Mental Model

The model only sees what your code sends. So code has to know what was left out, and it has to say so. Put one check before the model and one after it:

![Code chooses the documents that fit, and names the others on the page. A small model reads them. Code checks the reply. If it is good, it becomes the brief. If not, a large model tries, and code checks its reply too.](./figures/two-checks.svg)

- **Before:** what fits into the prompt? The rest is listed on the page as not read.
- **After:** is the reply good enough? If not, a larger model gets a chance, and its reply has to pass the same check.

---

## Worked Example

Get the [lab folder](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/02-provider-agnostic-router/lessons/02-tiered-router-and-context-guard/lab).

```bash
cd starter && npm install
npm test        # 15 of 56 fail
```

### 1. Set the window yourself

A model's context window is its maximum. Your limit should be your own decision, because the maximum has surprises:

- **Ollama** picks a window by itself, and it can be [as small as 4,096 tokens](https://docs.ollama.com/context-length). In [the core lesson](../../../../core/02-model-routing-economics/lessons/03-context-windows-and-prompt-caching/tutorial.md), it dropped old messages without an error.
- **Claude Haiku 5.5** takes a million tokens. But a prompt over 100,000 costs [five times as much per token](https://platform.claude.com/docs/en/about-claude/pricing).

So each route gets a `window`: 20,000 tokens in the cloud and 8,192 for a local model. For Ollama, you also have to send it, as `num_ctx`.

### 2. Guess too high

You need the size of the prompt before you send it. A common rule says that a token is about four characters. We compared it with what Claude really counted:

| Text | Real tokens | 4 characters a token | 1.5 bytes a token |
| :--- | ---: | ---: | ---: |
| Our documents, in English | 777 | 519 | 1,384 |
| Turkish | 354 | 156 | 478 |
| Japanese | 269 | 78 | 624 |
| A table of numbers | 1,019 | 443 | 1,182 |

The common rule was too low every time. The lab counts one token for every 1.5 bytes, which was high enough for all seven texts that we tried. In the cloud, the wasted room doesn't matter, because our window is far below the real limit.

For a local model, 8,192 is the real limit, and other models count differently. So the record has both numbers: `planned_tokens` is our estimate, and `tokensIn` is what the model counted. The first should always be higher.

If you need to be closer, Anthropic has [a free endpoint](https://platform.claude.com/docs/en/build-with-claude/token-counting) that counts for you. It is one more request to wait for.

### 3. Leave out whole documents, and say so

```ts
for (const document of documents) {
  const size = tokens(promptFor("", [document]));
  if (plan.tokensIn + size + MAX_OUTPUT > window)
    plan.notRead.push(document);
  else {
    plan.read.push(document);
    plan.tokensIn += size;
  }
}
```

`tokensIn` starts with the instructions, the schema and the question. The reply needs room too, so `MAX_OUTPUT` counts.

With room for only seven documents, the model still finds no return policy. But now the answer has a list for Mia:

```json
"notRead": [
  "Refund policy",
  "Warehouse mail, 2 December",
  "Reviews, November",
  "Meeting notes, 5 December",
  "Supplier call"
]
```

She knows where to look. The names come from code, so they are always right.

### 4. Start small

Claude Haiku 5.5 costs a twentieth of Claude Sonnet 5 per token, so it reads first. When something goes wrong, the next step depends on what it was:

| Problem | Ask next |
| :--- | :--- |
| The provider: an error, no credit, too slow | The same tier at another provider |
| The reply: cut off, declined, wrong shape, no real quote | A large model |

A larger model doesn't help when the provider is down. And if a question is too hard for one small model, we don't expect another small one to do better.

"Good enough" is a rule in code. If the reply makes points, at least one needs a quote that is really in the document:

```ts
return reading !== null && (reading.points.length === 0
  || reading.points.some((point) => holds(point, documents)));
```

[The core lesson](../../../../core/02-model-routing-economics/lessons/02-tiered-model-routing/tutorial.md) was stricter. There, a wrong reply paid a refund, so the large model reread every reply that would pay. A wrong brief moves no money, and Mia can check each source. If a reply triggers something expensive, use the stricter rule.

### 5. Find out how often you need the large one

We asked 24 questions about the twelve documents. For eight of them, the documents have no answer. We counted the replies that quote the right document, or find nothing when there is nothing:

| Model | Replies |
| :--- | ---: |
| Claude Haiku 5.5, each question twice | 48 of 48 |
| Claude Sonnet 5, each question once | 24 of 24 |

None of the small model's replies would have failed our check. It is a safety net that costs nothing until it is used.

It doesn't catch everything. We didn't grade the claims, and one of the worst came from the large model:

> The page doesn't list the lamp height, and someone suggested printing it on the box to reduce returns.

The quote behind it is real: "Sam suggests printing the lamp height on the box." But no document says whether the page shows the height. A real quote shows where a claim comes from. It doesn't prove the claim.

We also had a second rule in mind: ask the large model whenever the small one finds nothing. Nobody can check an empty answer, so that sounds careful. But it would have repeated 16 of the 48 replies at the higher price, and in all 16 there was nothing to find. We left it out.

These are short documents and simple questions. Yours will differ, so [run the same trial](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/02-provider-agnostic-router/lessons/02-tiered-router-and-context-guard/data) with your own.

---

## Common Pitfalls

- **Paying for a larger model when the prompt is the problem.** In an earlier trial, the small model listed up to nine points, and a few replies would probably have been cut off at our limit of 800 tokens. We told it to give at most four. Now the longest reply has 498 tokens.
- **Cutting without telling anyone.** "Keep the first 20" and "limit 50" in a database query do the same damage as a full window. Whatever drops something should also report it.
- **More attempts than time.** Two attempts of 4.2 seconds fit into our deadline of 9 seconds. A third wouldn't, so the lab stops after two.
- **Using a large window because you can.** Every token is paid for and has to be read before the reply starts. Choosing the right documents is better than sending all of them, and [the search lessons](../../../../core/06-context-engineering-rag/lessons/01-why-naive-rag-fails/tutorial.md) show how.

---

## Key Takeaway

> **Let code check what goes into a model and what comes out, and ask a larger one only when a check fails.**
