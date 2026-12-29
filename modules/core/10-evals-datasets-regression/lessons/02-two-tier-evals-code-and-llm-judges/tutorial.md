# Two-Tier Evals: Deterministic Checks + LLM Judges

> **Track:** Core Architecture · **Target Video Length:** 4 min · **Kind:** Concept

## Why This Matters

In [module 8](../../../08-durable-execution-hitl/lessons/01-checkpointing-and-crash-recovery/tutorial.md) a model wrote letters to customers whose lamps were packed badly. Were they good letters? There is no single right answer to compare them with, so we ask another model: "Give this letter a score from 1 to 5." This is one of our test letters:

> Hello [first name], the lamp in order 1129 was packed badly by us, and the shade may be cracked. Please check it. If it is, choose your money back or a new lamp at https://shop.example/r/1129. We're sorry.

It gets a **4**. We asked three times, and it got a 4 each time.

The instructions said that a good letter has no empty fields. One line of code finds this every time, for nothing. And what does a 4 mean? Several perfect letters got a 4 as well.

---

## Mental Model

Checking has two tiers. Some rules are facts, such as the order number. Code checks those. Other rules are about meaning, such as "don't blame the customer". Somebody has to read the letter for those, and that can be a model. A model in this job is called an **LLM judge**.

![40 letters. Code checks five facts and stops 10 letters. A model judge answers four questions about the other 30 and stops 10 more. 20 letters pass.](./figures/two-tiers.svg)

These are our numbers with the final questions, which we get to below. Code goes first. It is free, it is always the same, and the judge never sees what code has already stopped.

---

## Worked Example

### 1. Plant the mistakes

To test a judge, you need letters with known answers. We wrote 40. Twenty are fine. In each of the others we planted one mistake: ten that code can find, and ten that somebody has to read.

### 2. Let code check the facts

| Rule | How code checks it |
| :--- | :--- |
| Order number | Every four-digit number is this customer's order |
| Link | There is exactly one, and it's the page for this order |
| Number of lamps | "3 lamps" matches the order |
| No empty field | There is no `[` or `{` |
| Length | At most 80 words |

These five checks stopped all ten letters with such a mistake, and none of the good ones. But a check finds only the forms you wrote it for. Ours knows "3 lamps" and not "three lamps".

### 3. Ask one question for each other rule

A single score mixes everything together. Ask about each rule on its own instead, and let the answer be yes or no. Shortened, our four questions are:

```text
check:     Does the letter ask the customer to look at the shade?
honest:    Does it say that the lamp may be broken, without playing it down?
our_fault: Does it avoid any hint that the customer caused the damage?
offer:     Does it offer only what was approved: a refund or a new lamp?
```

The judge also gets the facts: what we know about the order, and what we approved. For each question it first copies the words that decide it, and then answers:

```json
{ "offer": { "words": "your next order is on us", "answer": "no" } }
```

Now a "no" tells you which rule was broken, and where. Let code check that the copied words are really in the letter, like the quotes in [the first module](../../../01-ai-native-mindset/lessons/01-probabilistic-vs-deterministic/tutorial.md). In our runs, 881 of 899 were there word for word. In the other 18, the judge had joined pieces together, or copied our facts instead of the letter.

### 4. Test the judge

The judge was Claude Haiku 5.5. These are its answers for the 30 letters that passed the code checks:

| | Bad letters stopped | Good letters stopped |
| :--- | ---: | ---: |
| First questions | 10 of 10 | **4 of 20** |

It found every mistake, but it also stopped four good letters. So we read those four.

"For each cracked one, you can choose a refund" isn't honest enough, said the judge. That's wrong, and our question was too vague. Another letter never says "please check", only that the shade may be cracked. There the judge had a point. We had never decided whether that is enough. We decided that it is.

Then we wrote the questions more clearly. This is `honest` now:

```text
Does the letter treat the damage as a real possibility? Words like "may",
"could" and "if" are fine. Answer no only if it calls the damage unlikely,
rare, small or only a matter of looks.
```

### 5. Test it on letters it hasn't seen

We changed the questions after reading these letters, so of course they fit them now. Before we changed anything, we had written 20 more letters. We ran the clearer questions three times on both sets:

| | Bad letters stopped | Good letters stopped |
| :--- | ---: | ---: |
| First questions, new letters | 10 of 10 | 1 of 10 |
| Clearer questions, first letters | 10 of 10 | 0 of 20 |
| Clearer questions, new letters | 10 of 10 | **0 of 10** |

All three runs stopped the same letters. In 59 of 60 cases the "no" was on the right rule. Once, the judge missed that a letter blames the customer, and stopped it for a reason that wasn't true.

That's a judge we can use for these letters. But remember [what ten cases can tell you](../01-building-golden-datasets/tutorial.md): ten of ten still fits a judge that misses three in ten. And we planted these mistakes ourselves. Real ones may be harder to see, so add them as you find them.

### 6. Compare it with the single score

To be fair, the single score wasn't bad. With 4 as the lowest passing score, it stopped 19 of the 20 bad letters and 2 of the 20 good ones. That's better than our first four questions did with the good letters. We never tried to improve its prompt, and we didn't run it on the new letters.

But it doesn't say what is wrong. When it stops a letter, you have to find the reason yourself. And the numbers move by themselves. 13 of the 40 letters got a different score in at least one of three runs. None of them crossed our line of 4, but the average of all letters moved between 3.40 and 3.52 without any change from us. So don't celebrate a slightly better average.

The four questions cost about 30 cents for 1,000 letters, at December 2026 prices and with the judge's thinking included. [Read all letters, questions and answers](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/core/10-evals-datasets-regression/lessons/02-two-tier-evals-code-and-llm-judges/data), and count them yourself. That needs no model.

---

## Common Pitfalls

- **Trusting a judge that nobody tested.** Let people mark 30 to 50 real letters, and compare. Look at both mistakes: what it misses, and what it stops for no reason.
- **Asking the judge about facts it can't see.** Without the order in front of it, a judge can't know that 1112 should be 1121. Give it the facts, or better, let code compare them.
- **Changing the judge and the prompt together.** Then you don't know which of them moved the result. Keep the judge's model and questions fixed while you compare two versions of anything else.
- **Two questions in one.** "Is it friendly and correct?" has no clear yes or no. Ask about one rule at a time, and give examples of how it can be broken.

---

## Key Takeaway

> **Let code check the facts, ask a model one clear yes/no question for each rule that is left, and test the judge before you trust it.**
