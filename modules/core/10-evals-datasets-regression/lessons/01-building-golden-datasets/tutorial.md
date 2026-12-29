# Building Golden Datasets from Real Failure Modes

> **Track:** Core Architecture · **Target Video Length:** 3 min · **Kind:** Concept

## Why This Matters

Our service reads customer messages and picks a reason for each one. A colleague finds a small model that costs a twentieth of the large one, and tries it on five messages:

> My desk lamp arrived last week and the shade came cracked. Can I get a refund?
>
> The glass was broken when I opened the box.
>
> The base has a big dent in it. I want my money back.
>
> Lamp arrived smashed. Refund please.
>
> There is a long scratch across the metal arm, it was like that out of the box.

Five out of five. It looks ready to ship.

In [module 2](../../../02-model-routing-economics/lessons/02-tiered-model-routing/tutorial.md) we gave the same small model 80 messages. It got 49 right.

---

## Mental Model

Read the five messages again. They all say the same thing: something arrived broken. So the test answered one small question, and nobody asked the others.

![80 messages in five kinds, one dot for each. The first five are all in the first row and all right. The small model gets most of the first three kinds right, 5 of 14 where people changed their mind, and 4 of 23 unclear ones.](./figures/five-of-eighty.svg)

A set of test cases with known right answers is called a **golden dataset**. It can only find mistakes in the kinds of messages it holds. So don't fill it with messages that come to mind. Start with the ones that went wrong.

---

## Worked Example

### 1. Write down one case

```json
{
  "message": "See the pictures. I think they speak for themselves.",
  "right_answer": "unclear",
  "why": "The words don't say what is wrong.",
  "from": "wrong refund"
}
```

`why` is the important field. In half a year, somebody will want to change that answer. The reason tells them what we were thinking.

### 2. Collect what went wrong

Good cases come from your own service:

- **A person changed the answer.** Every ticket that somebody corrected is a finished case: the message, the wrong answer and the right one.
- **A check failed.** The quote wasn't in the message, or the reply was cut off.
- **A customer came back.** They wrote again, because the first answer didn't help.
- **Ordinary messages.** Let a person check a few that were picked at random. They show the mistakes that nobody noticed, and they show it when a new version breaks something that used to work.

Replace names, addresses and order numbers with made-up ones before you save a message. This file will be copied to many laptops.

We have no real customers here, so we wrote our 80 messages ourselves. Some are easy, and many are difficult on purpose. These are three that the small model got wrong. The right answer is `unclear` each time:

| Message | Small model | Why it's hard |
| :--- | :--- | :--- |
| See the pictures. I think they speak for themselves. | damaged | The answer isn't in the words |
| It's two weeks late and it isn't even the one I ordered. | late | There are two reasons |
| Please cancel the refund I asked for yesterday, my husband has fixed it. | damaged | It asks for the opposite |

When you find one message like these, write two or three more of the same kind. Then a lucky answer doesn't hide the problem.

### 3. Agree on the right answers

Let two people answer each case without seeing the other's answer. Where they disagree, the model isn't the problem. Your rule is unclear.

"It arrived late and the shade is cracked" could be `late`, `damaged` or `unclear`. We decided that two reasons are always `unclear`. Write such a decision down and use it for every case. It belongs in the prompt too, or the model is tested on a rule that it never saw.

### 4. Count every kind

These are the saved replies from module 2. Two open models stand in for a cheap and an expensive one: `granite4:3b` and `gemma4:12b-it-qat`. The cheap cloud models may do better or worse, so copy the method and not the results.

| Right answer | Cases | Small model | Large model |
| :--- | ---: | ---: | ---: |
| damaged | 17 | 15 | 17 |
| late | 13 | 12 | 13 |
| wrong_item | 13 | 13 | 12 |
| changed_mind | 14 | 5 | 14 |
| unclear | 23 | **4** | 19 |
| **All** | **80** | **49** | **75** |

"49 of 80" says that the small model is worse. The rows say where: it hardly ever admits that a message is unclear.

Then look at what it said instead. 12 of those 19 messages became `damaged`, and in our service each of them is a refund that nobody should have paid yet.

Don't read too much into one case. The small model looks better at `wrong_item`, 13 to 12. But it also said `wrong_item` for 11 messages that were something else.

### 5. Know what a score can tell you

Suppose the cases were picked at random. Then a score is only an estimate, and with few cases it is a rough one:

| Score | The true share is probably between |
| :--- | ---: |
| 5 of 5 | 48% and 100% |
| 20 of 20 | 83% and 100% |
| 49 of 80 | 50% and 72% |
| 75 of 80 | 86% and 98% |

These are 95% ranges, by the [exact method for small samples](https://www.itl.nist.gov/div898/handbook/prc/section2/prc241.htm). Even a perfect five of five fits a model that is wrong four times in ten.

And our 80 cases aren't random. They are hard on purpose, so "49 of 80" doesn't mean that 61% of real messages would be right. To know that share, take a random sample of real messages.

Use the hard set to compare two versions. But be fair: if all the hard cases are mistakes of the old version, the old version can only lose. That's one more reason to keep ordinary messages in the set.

[Run the numbers yourself](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/core/10-evals-datasets-regression/lessons/01-building-golden-datasets/data). It needs no model.

---

## Common Pitfalls

- **Letting the model write the right answers.** Then you test whether it agrees with itself. A model can suggest an answer, but a person has to decide.
- **Testing on the cases you tuned with.** In module 2, sending long messages to the large model looked good on the 40 messages we had: two wrong refunds. On 40 new ones it let seven through. Keep some cases that you look at only at the end.
- **A set that never grows.** Each new kind of mistake becomes a new case, in the same change that fixes it. Keep the file in Git, next to the prompt.
- **Changing an answer so that the test passes.** If the right answer was wrong, change it, and say why in `why`. A colleague should look at it like at any other change.

---

## Key Takeaway

> **Start your test set with the messages that went wrong, write down the right answer for each, and count every kind on its own.**
