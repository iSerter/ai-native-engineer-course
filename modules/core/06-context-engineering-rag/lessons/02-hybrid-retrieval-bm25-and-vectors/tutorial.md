# Hybrid Retrieval: BM25 + Vectors + RRF

> **Track:** Core Architecture · **Target Video Length:** 4 min · **Kind:** Concept

## Why This Matters

A customer writes, "I dropped my lamp, do you still have SH-4471?"

Search by meaning, from [the last lesson](../01-why-naive-rag-fails/tutorial.md), puts the right part in 45th place. So we switch to a search that looks for exact words, and it finds the part.

The next customer writes, "it was smashed when I opened the box." The page they need is called "Something arrived damaged". It doesn't contain a single word of the question. Search by words doesn't return it at all, and search by meaning puts it first.

Each search finds what the other one misses. We need both, and one list of five.

---

## Mental Model

Run both searches, and merge the two lists by **place**:

![Search by meaning and search by words each return a list. The right part is second in the words list only. Merged by place, it is fourth in the final five.](./figures/two-lists.svg)

Why not add up the scores? Because they don't measure the same thing. In our example, the best score by meaning is 0.68 and the best by words is 10.51. Added together, the score by words would decide almost everything. A place means the same in both lists.

---

## Worked Example

### 1. Add a search by words

**BM25** is the usual way to rank texts by the words they share with the question. A word that few texts contain counts for more, so "SH-4471" counts for a lot and "lamp" for almost nothing. It's the [default in Elasticsearch](https://www.elastic.co/docs/reference/elasticsearch/index-settings/similarity).

Look at how your search engine splits words. [Elasticsearch's default](https://www.elastic.co/docs/reference/text-analysis/analysis-standard-analyzer) cuts at a hyphen, so "SH-4471" becomes two words and loses some of what makes it exact. Ours keeps it whole.

### 2. Merge by place

This is called **Reciprocal Rank Fusion**, or RRF. Each text gets points from every list it is in: 1 / (60 + its place).

```text
function merge(lists, keep = 10):
  points = {}
  for list in lists:
    for place, text in first(list, keep), counting from 1:
      points[text] += 1 / (60 + place)
  return texts sorted by points, highest first
```

The 60 comes from [the paper that introduced it](https://cormack.uwaterloo.ca/cormacksigir09-rrf.pdf), and many tools use it. SH-4471 is second by words, so it gets 1 / 62 = 0.0161. That is enough for fourth place.

### 3. Keep the lists short

How much of each list should we merge? More sounds safer. We asked for all 400 parts in that sentence, and asked our 23 questions in customers' words, and counted how often the right text was in the best five:

| Search | Part number in a sentence | In the customer's words |
| :--- | :--- | :--- |
| By meaning | 214 of 400 | 19 of 23 |
| By words | 400 of 400 | 12 of 23 |
| Both, 50 of each | 340 to 345 of 400 | 17 of 23 |
| Both, 20 of each | 389 to 399 of 400 | 17 to 18 of 23 |
| **Both, 10 of each** | **400 of 400** | **18 of 23** |
| Both, 5 of each | 400 of 400 | 19 of 23 |

Some rows give a range, because many texts get exactly the same score by words. We counted 20 times, with those texts in a different order each time. (The first number, 214, is lower than in the last lesson. This question is longer, and the extra words make it harder for search by meaning.)

With 50 of each, merging loses at least 55 parts that search by words had found. Here is one of them, SW-9339:

| Text | By meaning | By words | Points |
| :--- | :--- | :--- | :--- |
| Dimmer SW-9214, wrong | 11th | 23rd | 1/71 + 1/83 = 0.0261 |
| Dimmer SW-9339, right | 81st | 2nd | 1/62 = 0.0161 |

Why is the wrong dimmer in the words list at all? The only word it shares with the question is "lamp", and so do 126 other texts with exactly the same score. Its 23rd place is luck. But it gets points from both lists, and with the constant at 60, any text that is somewhere in both lists of 50 beats a text that is first in only one.

There are two ways out, and each one brings back all 400:

- **Merge only the top of each list.** Texts that share only "lamp" rarely get that far. This is the simple one, and we take ten.
- **Ignore words that most texts contain.** "Lamp" is in 412 of our 423 texts. Without such words, even 50 of each finds all 400, and 19 of the 23 other questions.

This depends on your texts. Elasticsearch's page on RRF says that [merging more improves the results](https://www.elastic.co/docs/reference/elasticsearch/rest-apis/reciprocal-rank-fusion), and for our part numbers the opposite was true. So try a few sizes on your own questions, and check your choice on questions you haven't used.

### 4. Know what it costs

Merging isn't free. "It keeps going on and off" had the right page in third place by meaning, and in eighth place after merging. Of the 23 questions in customers' words, merging lost two and won one. In return, it won 186 part numbers.

Five of each did one question better than ten. That is too small a difference to choose by. We take ten, because the next lesson sorts the results once more and can use a longer list.

[Run it yourself](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/core/06-context-engineering-rag/lessons/02-hybrid-retrieval-bm25-and-vectors/data). The vectors are saved, so you need no model.

---

## Common Pitfalls

- **Calling PostgreSQL's ranking BM25.** Its built-in `ts_rank` [doesn't use information about the other texts](https://www.postgresql.org/docs/current/textsearch-controls.html#TEXTSEARCH-RANKING), so a rare word counts no more than a common one. It can still find an exact number, but the usual query functions want every word to match. For a whole sentence, join the words with OR. For BM25 you need an extension or another search engine.
- **Trusting rare words too much.** For "do you still have SH-4471?", our search by words puts the page "Which model do I have?" first. In a parts catalogue, "do", "I" and "have" are rare too. You can give most engines a list of words to ignore. Check what is on it: [Elasticsearch's English list](https://www.elastic.co/docs/reference/text-analysis/analysis-stop-tokenfilter) has none of these three.
- **Measuring one kind of question.** Search by words alone looks perfect on part numbers. Always count both kinds.

---

## Key Takeaway

> **Search by meaning and by exact words, merge the two lists by place, and keep them short so that a good answer from one list isn't lost.**
