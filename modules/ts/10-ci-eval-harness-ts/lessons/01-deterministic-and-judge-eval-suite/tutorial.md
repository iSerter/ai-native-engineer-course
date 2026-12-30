# Lab: Building a Two-Tier Eval Harness in TypeScript

> **Track:** TypeScript Full-Stack · **Target Video Length:** 4.5 min · **Kind:** Lab

## Why This Matters

Atlas has 406 tests, and all of them are green. Now ask it our oldest question, "What do our customers say about delivery?":

> Late parcels were the main complaint in November customer messages [D1].

D1 says: "41 of 180 messages in November were about late parcels." It doesn't say what the other 139 were about. So nobody knows if that was the main complaint.

We asked three times, and got such a sentence each time. No test noticed, because our tests use saved replies. They check **our code**. Nobody checks what the model writes.

---

## Mental Model

![90 briefs go through two checks. Code stops 14. A judge reads the others and stops 16. 60 are good. The judge itself was tested with 100 sentences that people have labelled.](./figures/two-tiers.svg)

[The core lesson](../../../../core/10-evals-datasets-regression/lessons/02-two-tier-evals-code-and-llm-judges/tutorial.md) had two tiers. Code checks the facts first, because that's free. Then a model answers a question about the meaning. We call this model the **judge**.

These are our real numbers: 30 questions, three times each, answered by Claude Haiku 5.5. A third of the briefs weren't good.

---

## Worked Example

Get the [lab folder](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/10-ci-eval-harness-ts/lessons/01-deterministic-and-judge-eval-suite/lab).

```bash
cd starter && npm install
npm test          # 12 of 428 fail
npm run evals     # 30 of 30 are good, three times
```

30 of 30 looks great. But the checks are still empty. **An eval that finds nothing looks like a perfect app.**

### 1. A case says what must be true

```json
{ "question": "What did late parcels cost us in November?",
  "documents": ["D1", "D3", "D2", "H18"],
  "cites": [],
  "why": "Only management's documents say that, and Mia can't read them." }
```

We don't write down the perfect brief, because there are many good ones. `cites` says which documents a good brief has to use. Here the list is empty: these documents don't have the answer, so Atlas should say that it found nothing. 8 of our 30 cases are like this.

### 2. Code checks the facts (TODO 1)

```ts
if (cites.length === 0 && points.length > 0)
  problems.push("the documents don't answer this, but it says something");
for (const id of cites)
  if (!points.some((point) => point.document === id))
    problems.push(`nothing from ${id}`);
```

The brief comes from `createBrief`, the function that the app uses too. So the retry and the check of the quotes are part of the test.

Code stops 14 of the 90 briefs. In 10 of them, both replies broke our contract, for example with more than twelve words in a sentence. In the other 4, Atlas should have found nothing, but the brief has text in it.

Read these too. One of the 4 only says "The documents give no count of happy customers in November." That's true. It's just in the wrong place, because Atlas has its own field for what is missing.

### 3. A judge reads the rest (TODO 2)

Is "the main complaint" in D1? Code can't see that. So we ask a model about each sentence:

> Would a careful colleague who has read only this document agree with the sentence?

It has to answer yes or no, and to copy the words that are wrong. And we ask three times:

```ts
return votes.every(({ answer, words }) =>
  answer === "no" && says(sentence, words)) ? votes[0]!.words : null;
```

A sentence is stopped only if all three votes say no, and each one names words that are really in the sentence. If a vote is missing, nobody has judged the brief, and that's never a yes.

The judge stops 16 more briefs. All three briefs about delivery are among them.

### 4. Test the judge (TODO 3)

Why should we believe this judge? It's the same model that made the mistakes. So we labelled 60 sentences before we asked any judge: 30 good ones, and 30 that say too much. We wrote most of the bad ones ourselves.

Our first question found all 30 bad sentences. But it also stopped 7 of the 30 good ones, such as "No, lamps take bulbs up to 9 watts only". One reason: the judge didn't know that somebody had asked about a 12 watt bulb. So we gave it the question too, and wrote clearer rules. We also ask three times now. With that, it found all 30 again, and stopped **none** of the good ones.

Perfect? We had written the rules with these 60 sentences in front of us. So we took 40 new ones at random from real briefs, and labelled them as well. (Some of these briefs were made with the prompt of the next lab.) 39 sentences are fine:

| The judge | Good sentences stopped, of 39 |
| :--- | ---: |
| First question, one vote | 13 |
| Clearer question, one vote | 3, 5 and 5 |
| Clearer question, three votes | **3** |
| Clearer question, Claude Sonnet 5.6, one vote | 5 |

So it's 3 of 39, and not 0 of 30. **Test a judge on sentences that you haven't used yet.** Even 3 may be a little too good, because we chose the three votes after we had seen all 100. And a larger model wasn't better here, although its tokens cost 20 times as much.

This sample says nothing about what the judge misses. It has only one bad sentence, because we had left out the ones that we knew already, such as "the main complaint".

`npm run judge` prints the result for the judge with three votes. We also saved [all answers of the other judges](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/10-ci-eval-harness-ts/lessons/01-deterministic-and-judge-eval-suite/data), so you can count them yourself.

### 5. Read what it stopped

We read the 16 briefs that the judge had stopped. We think that 14 of them really say too much. Two are debatable. "Customers said they would reorder" is one of them: it was three customers.

```text
3 of 3  What do our customers say about delivery?
        says too much ("the main complaint"): Late parcels were …
3 of 3  Give me the two biggest problems in November.
        says too much ("the top complaint"): Late parcels were …
```

Now we know what to work on. The model reads "41 of 180", and turns it into a ranking. In [the next lab](../02-github-actions-eval-gate/tutorial.md), we change the prompt and see if that helps.

---

## Common Pitfalls

- **Only questions that have an answer.** Then an app that always says something gets full marks.
- **A judge that was tested only on invented mistakes.** Those are easy to see. And real briefs have many more good sentences than bad ones. So even a few false alarms in 100 can be more than the real finds.
- **Changing the judge and the app at the same time.** If the number moves, you don't know why.
- **Running the evals with every `npm test`.** They cost money, and they can change without any change from you. Our tests check the evals with saved votes. The real run is a command of its own.

---

## Key Takeaway

> **Let code check what it can, ask a judge about the rest, and test the judge on real sentences before you believe it.**
