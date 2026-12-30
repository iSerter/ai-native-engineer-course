# Lab: Reranking & Token-Budgeted Context Assembly

> **Track:** TypeScript Full-Stack · **Target Video Length:** 4 min · **Kind:** Lab

## Why This Matters

After [the last lab](../01-hybrid-search-pgvector-drizzle/tutorial.md), our search finds every part number. But of 23 questions in customers' own words, six still don't get their page. A slower model that reads the question and each text together [can sort the results better](../../../../core/06-context-engineering-rag/lessons/03-metadata-filtering-and-reranking/tutorial.md). So we add a small one, [ms-marco-MiniLM-L6-v2](https://huggingface.co/cross-encoder/ms-marco-MiniLM-L6-v2), and count how often the right document is in the best five:

| The customer writes | Search only | Sorted again |
| :--- | :--- | :--- |
| in their own words | 17 of 23 | 19 of 23 |
| SH-4471 | 100 of 100 | 100 of 100 |
| SH 4471 | 100 of 100 | 100 of 100 |
| SH4471 | 100 of 100 | **89 of 100** |

The customers' words got better, as we hoped. And eleven parts are gone. The search had found them, and the smarter model threw them out.

If we had only counted the first row, we would never have known.

---

## Mental Model

Each step makes the pile smaller, and each step can lose the right text:

![The question gets the spelling of the documents. The search takes up to 20 of 427 texts, a model sorts them, and the best five that fit into 1,500 tokens go into the prompt.](./figures/smaller.svg)

- **The search** is quick, and finds up to 20 texts that could fit.
- **The model** is slow, and puts them in order.
- **The limit** decides how many go into the prompt.

A model that sorts can't bring back what the search has missed. It can only move things up or down, and what moves below the fifth place is gone.

---

## Worked Example

Get the [lab folder](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/06-hybrid-rag-pgvector-ts/lessons/02-reranking-and-context-budgeter/lab).

```bash
cd starter && npm install
npm test            # 13 of 193 fail
npm run measure
```

### 1. Sort again, but don't depend on it

`score` asks the model for one number per text (shortened):

```ts
try {
  const scores = await within(waitMs, score(question, found));
  return found.map((document, place) => ({ document, place }))
    .sort((a, b) => scores[b.place] - scores[a.place])
    .map((one) => one.document);
} catch (error) {
  report(`the results were not sorted again: ${reasonOf(error)}`);
  return found;
}
```

The search worked without this model yesterday. So when the model is down, or takes longer than half a second, we keep the order of the search. The log says so, because otherwise nobody would notice that the results got worse.

On our laptop, 20 texts took about 0.05 seconds. The time limit is for a model behind a network call. Inside the same process, a busy model also stops the timer.

### 2. Count, and find the eleven parts

Now `npm run measure` shows the 89 from above. Why this row?

In the last lab, we wrote every part number in one way for the search by words. The new model doesn't use that column. It reads the customer's "SH4471" next to our "SH-4471", and for it these are just different letters. So we fix the question once, before anything else sees it (shortened):

```ts
export const asInTexts = (question: string) =>
  question.replace(PART_NUMBER,
    (_, kind, number) => `${kind.toUpperCase()}-${number}`);
```

```ts
const asked = asInTexts(question);
// asked goes to the search by words, to the vectors and to the scores
```

| The customer writes | Best three, search only | Best three, sorted again |
| :--- | :--- | :--- |
| SH-4471, in any spelling | 85 of 100 | **100 of 100** |
| in their own words | 16 of 23 | 18 of 23 |

All eleven are back, and now we also see what the model is good at. The right part is always among the best three.

### 3. Send less

If the best texts come first, we need fewer of them. A brief for Mia used ten documents. We asked a real model, Claude Haiku 5.5, four questions, first with the ten best from the search, and then with the five best after sorting. On average, a question took 2,038 tokens with ten texts and 1,713 with five. Everything else in the prompt stays the same, so the difference is only the texts.

For three questions, nothing that the first answer had used was missing. For the fourth, "What do late parcels cost us, and what are we doing about it?", something was. The answer with ten texts used the call notes, where customers say that they would order again if the date had been right. The model put these notes in ninth place, and with five texts they are gone. You can [read both answers](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/06-hybrid-rag-pgvector-ts/lessons/02-reranking-and-context-budgeter/data/ten-and-five.json). We take five, and we know what it costs.

### 4. Give the texts a limit

Five documents can still be long. Somebody saves "All mails about delivery" in one document with 300,000 characters. It can still be among the best five, because our sorting model reads only the first 512 tokens. And a window of a million tokens has room for all of it:

```text
without a limit:   201,322 tokens
with a limit:        1,265 tokens
```

You would pay for all 300,000 characters, every time. (Both numbers are our own estimate before the call, so you can't compare them with the measured ones above.) So the texts [get their own part of the prompt](../../../../core/06-context-engineering-rag/lessons/04-context-budgeting-and-memory-pruning/tutorial.md), however large the window is:

```ts
if (plan.textTokens + size > forTexts || …) plan.notRead.push(document);
else plan.read.push(document);
```

A document goes in whole or not at all, and the next one still gets a chance. The page already tells Mia which documents nobody read. And `text_tokens` is in the record of each request. When the prompt gets longer one day, you see if the documents did it.

---

## Common Pitfalls

- **Looking only at the total.** From 17 to 19 sounds like two won. In fact, four pages came into the best five and two fell out. "It isn't steady on my desk" had the right page in first place, and now it's tenth. Look at the ones you lose.
- **Cutting at a score.** For "do you take Visa", the right page is first, with a score of −11.0. For a student refund, which no document mentions, the best one gets −5.6. A higher score doesn't mean that the answer is there. Use the order only.
- **Expecting it to find things.** For two of the 23 questions, the right page isn't among the texts that the search hands over. No sorting can help them.

---

## Key Takeaway

> **Let a slower model pick the few texts that you send, and count what it loses before you trust it.**
