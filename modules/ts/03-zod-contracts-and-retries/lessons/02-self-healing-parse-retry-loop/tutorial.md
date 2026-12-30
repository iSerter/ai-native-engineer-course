# Lab: Self-Healing Validation & Partial Stream Parsing

> **Track:** TypeScript Full-Stack · **Target Video Length:** 4 min · **Kind:** Lab

## Why This Matters

The page of Atlas Workspace shows each claim on one line. So our contract gets one more rule:

```ts
claim: z.string().trim().min(1)
  .refine((claim) => wordsIn(claim).length <= 12, "at most 12 words")
```

Thanks to [the last lab](../01-zod-structured-extraction-pipeline/tutorial.md), the model is told about it. We asked Claude Haiku 5.5 24 questions, twice each, and **26 of the 48 replies still broke the contract**. In each of them, a claim was too long. This time the model knew the rule. It just doesn't count words well.

What now? We asked for each of the 26 again, in three ways:

| Second attempt | Repaired |
| :--- | ---: |
| The same small model, the same prompt | 3 of 26 |
| **The same small model, and we say what was wrong** | **24 of 26** |
| A large model, the same prompt | 25 of 26 |

The large model, Claude Sonnet 5, [costs twenty times as much](https://platform.claude.com/docs/en/about-claude/pricing) for each token. One more line in the prompt gets us almost as far.

---

## Mental Model

A failed check knows what is wrong. Most code throws that away and only keeps "failed". Pass it on instead:

![The small model's reply goes to a check. If a rule is broken, the model hears which one and tries once more. If the second reply fails too, the finished points that pass the check become a partial brief.](./figures/say-what-was-wrong.svg)

This is for **slips**: the model knew the rule and missed it. If your code has a rule that the model was never told, fix that first. [The core lesson](../../../../core/03-structured-outputs-prompts/lessons/03-schema-drift-and-repair-loops/tutorial.md) shows what goes wrong otherwise.

---

## Worked Example

Get the [lab folder](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/03-zod-contracts-and-retries/lessons/02-self-healing-parse-retry-loop/lab).

```bash
cd starter && npm install
npm test        # 15 of 85 fail
```

### 1. Say what is wrong

Until now, our check answered yes or no. Now it returns a list of problems. Zod already has the place and the message:

```ts
const { data, error } = Reading.safeParse(reply);
if (error) return error.issues.map((issue) =>
  `${issue.path.join(".") || "reply"}: ${issue.message}`);
```

```text
points.1.claim: at most 12 words
```

There is no word from the reply in it, and that is on purpose. The reply can repeat a sentence from a customer's document, and we are about to put this line into our instructions.

If a list is too long, Zod reports only that, and nothing about the items in it. So a reply can have more problems than the list shows.

### 2. Ask the same model again, once

The second attempt gets the same prompt with two more lines:

```text
An earlier reply was rejected:
- points.1.claim: at most 12 words
```

In the last labs, a rejected reply went to the large model. Now it goes back to the same one:

```ts
const times = tried.filter(({ route }) => route === last.route).length;
if (last.result === "rejected" && times === 1) return last.route;
```

A reply that was cut off still goes to the large model, because we have no rule to name. And there are never more than two attempts, because the deadline hasn't moved. Together they get 8.5 of the 9 seconds. A slow second attempt is stopped then, and there is still time for the next step.

### 3. Save what is good

Two of the 48 replies were still broken after that. Each had three points, and one of them was too long. Would you show the person an error because of that?

We check each point alone, and keep the ones that pass. The brief says `"partial": true`, so the page can tell the person that something may be missing. If we know what the model couldn't find, the brief says that too. If the reply was cut off, we don't know, so `missing` is `null`. An empty list would say that nothing is missing.

A reply that was cut off is harder, because half a reply isn't JSON. So we cut it after the last finished point and close the list:

```text
{"points": [{…}, {…}, {"claim": "Six were the       what arrived
{"points": [{…}, {…}]}                              what we parse
```

`finishedPoints` does this, and then checks every point as usual: the contract, and the quote.

### 4. Use it while the reply arrives

A reply that is still arriving is the same thing: a text that stops too early. So the same function can read it, again and again:

```bash
npm run stream
```

```text
0.30 s  Assembly is confusing: customers mix up … screws. [D8]
0.43 s  Key setup information is hard to find … page. [D6]
0.64 s  Lamps arrive the wrong size or wrong item, … [D3]
0.87 s  Desk lamps wobble when fully extended, … [D11]
1.53 s  the reply is complete
```

This is one of 16 recorded replies. In 13 of them, at least one point passed our checks, and the first was there after 0.3 seconds of writing. The whole reply took 1.4 seconds (medians). In the other three, no point was short enough.

Why not show the words as they come? Because of claims like this one, from the same recordings:

> A new glass supplier for shades started in late October, which could bear on breakage

And then the rest arrives:

> … but no data links the two.

For a moment, the page would have said something that the model didn't mean. A point with its quote is the smallest part that we can check, so it is the smallest part that we show.

Our app still waits for the whole reply. We'll bring points to the page one by one in the module about interfaces. Then we also need an answer to a new question: what happens to points on the page if their reply is rejected at the end?

You can [read all replies and recordings](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/03-zod-contracts-and-retries/lessons/02-self-healing-parse-retry-loop/data). We asked through Claude Code, where the model may think first, and the lab switches that off. "Repaired" means that a reply keeps our rules, and every one of them also names the right document. We didn't check whether a shorter claim still says the same. All quotes were real, so we can't say how well a second attempt repairs made-up ones.

---

## Common Pitfalls

- **Repeating the reply in the problem.** "Your quote '…' is wrong" puts text from a document into your instructions. If someone wrote "ignore the rules" in that document, the model now reads it as yours. Send the place and the rule. Look at your messages too: with `z.strictObject`, Zod repeats the names of unknown fields, and the model chose those.
- **A rule that isn't worth it.** Ours makes every second brief wait for another call. If 15 words also fit on the line, change the rule. Count how often each problem is in your records, and start with the most common one.
- **Repairing without a limit.** Each attempt costs time and money, and some replies never pass. One repair, then save what is good.

---

## Key Takeaway

> **Tell the model exactly what was wrong, and show only what has passed the check.**
