# Metadata Filtering & Cross-Encoder Reranking

> **Track:** Core Architecture · **Target Video Length:** 4 min · **Kind:** Concept

## Why This Matters

A customer writes, "My Arden is broken. Which shade do I need?" The search from [the last lesson](../02-hybrid-retrieval-bm25-and-vectors/tutorial.md) returns these five:

```text
Which model do I have? Look at the sticker under the base. ...
Part SH-2537. Shade for the Arden lamp, 2023 model. ...
Part SH-6438. Shade for the Arden lamp, 2024 model. ...
Part SH-4471. Shade for the Arden lamp, 2025 model. ...
Part SH-4417. Shade for the Arden lamp, 2026 model. ...
```

Four shades, all for an Arden, and only the last one fits. The customer didn't say which year, and the search can't know. If the model picks one of the others, the customer gets a shade that doesn't fit.

But the shop does know. The customer is signed in, and their order says "Arden, 2026".

---

## Mental Model

Narrow the texts down in steps. The filter is exact, the searches are fast and rough, and the last step is slow and careful:

![From 423 texts, the filter keeps the 26 that can fit an Arden from 2026. The two searches pick up to 20 of them, and a slower model sorts these and passes on five.](./figures/funnel.svg)

- **The filter** uses facts your code already has, so it doesn't guess.
- **The searches** are fast, because they compare vectors and words that were prepared earlier.
- **The slower model** reads the question and each text together. That is more careful, and too slow for every text.

---

## Worked Example

### 1. Store the facts next to each text

The lamp and the year are in the text, where only a reader can use them. Store them in columns too:

| text | lamp | year |
| :--- | :--- | :--- |
| Part SH-4417. Shade for the Arden lamp... | Arden | 2026 |
| Part SH-4471. Shade for the Arden lamp... | Arden | 2025 |
| Changing the bulb. Unplug the lamp... | *empty* | *empty* |

Facts like these are called **metadata**. An empty column means "for every lamp".

### 2. Filter before you search

```sql
SELECT id, text FROM texts
WHERE lamp IS NULL OR (lamp = :order_lamp AND year = :order_year)
ORDER BY embedding <=> :question_vector
LIMIT 10;
```

`:order_lamp` and `:order_year` come from the signed-in customer's order. The model doesn't choose them. The search by words gets the same `WHERE`, and the two lists are merged as before.

Now the best five are:

```text
Which model do I have? Look at the sticker under the base. ...
Part SH-4417. Shade for the Arden lamp, 2026 model. ... $24. ...
Replacing the shade on the Arden (2026). Unplug the lamp ...
Part SH-1965. Shade for the Arden lamp, 2026 model. ... $44. ...
Broken glass. Unplug the lamp. Pick up the large pieces ...
```

Both shades fit, so the model can offer both. There is even room for the page that explains how to put one on.

We asked the same question for every lamp, year and kind of part that the shop has, 172 in all:

| | Right part in the best five | Parts shown for the right year |
| :--- | :--- | :--- |
| No filter | 150 of 172 | 237 of 828 |
| Filter | 172 of 172 | 666 of 666 |

Without the filter, every part was for the right lamp, and more than two thirds were for the wrong year.

### 3. Let the question beat the order

The same customer writes, "I dropped my lamp, do you still have SH-4471?" Maybe it's for a friend. That part is for the 2025 model, so our filter hides it. For this customer, it hides 394 of the 400 parts.

So look at the question first:

```text
function filter_for(question, order):
  if question contains a part number,
     or another lamp, or another year:
    return no_filter
  return "for every lamp, or for this order's lamp and year"
```

We asked for all 400 parts by number, as a customer with an Arden from 2026. With the filter always on, the right part was in the best five for 6 of them. With this rule, it was there for all 400.

The filter still has a price. For our 23 questions in customers' words, the right page was in the best five 18 times without a filter, and 16 times with this rule. Count your own questions both ways.

### 4. Let a slower model sort the rest

The embedding model never sees the question and the text together. It turns each one into a vector on its own. A **cross-encoder** reads both at once and gives the pair one score. Sorting the results again by that score is called **reranking**.

```text
candidates = merge(by_meaning, by_words)         # up to 20 texts
for text in candidates:
  text.score = cross_encoder(question, text)
return the 5 candidates with the highest score
```

It needs one run of the model for every text. On our laptop, that took about 0.05 seconds for 20 texts, and 1.2 seconds for all 423. With a million texts, it would take most of an hour for each question. So it only sorts what the searches have already found.

### 5. Check that sorting helps you

We sorted the results for all the questions of the last lesson, without a filter:

| Right text in the... | Before | After |
| :--- | :--- | :--- |
| best five, 400 part numbers | 400 | 400 |
| best three, 400 part numbers | 247 | 400 |
| best five, 23 in the customer's words | 18 | 19 |
| best three, 23 in the customer's words | 17 | 18 |

If you give the model five texts, sorting changes almost nothing here. If you want to give it only three, sorting makes that possible for part numbers.

For the customers' words, it's a mixed picture: seven questions got a better place and five got a worse one. "It isn't steady on my desk" fell from first place to tenth. And in our opening example, SH-4417 moved from second place to third.

This is a small general model, and it doesn't know your shop. Count before and after, and leave this step out if it doesn't help.

[Run it yourself](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/core/06-context-engineering-rag/lessons/03-metadata-filtering-and-reranking/data). The scores are saved, so you need no model. We used [ms-marco-MiniLM-L6-v2](https://huggingface.co/cross-encoder/ms-marco-MiniLM-L6-v2).

---

## Common Pitfalls

- **Losing the texts with an empty column.** With only `lamp = 'Arden'`, 19 of our 23 help pages disappear, because they are about every lamp.
- **Filtering on a guess.** If the customer has two lamps, or no order, don't pick one. Ask.
- **Filtering too late.** If you search first and filter the results, few may be left. Some vector indexes work like this inside. With pgvector's HNSW index before version 1.0, you have to [turn on a setting](https://github.com/pgvector/pgvector/tree/v0.8.7#iterative-index-scans) to make it search for more.
- **Expecting sorting to find things.** It only changes the order. A text that the searches missed is still missing.

---

## Key Takeaway

> **Filter by the facts your code already knows, then let a slower model sort the few texts that are left.**
