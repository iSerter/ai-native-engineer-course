# Why Naive Chunking + Vector Search Fails

> **Track:** Core Architecture · **Target Video Length:** 3 min · **Kind:** Concept

## Why This Matters

The lamp shop adds a help assistant. Before the model answers, code searches the shop's texts and puts the best five in the prompt. This is called **retrieval-augmented generation**, or RAG.

A customer asks, "Do you have SH-4471?" That is the glass shade for last year's Arden desk lamp. It's in stock for $24. The search returns these five:

```text
Part BS-5902. Base for the Fjord lamp, 2023 model. ...
Part SW-2278. Dimmer for the Fjord lamp, 2025 model. ...
Part BS-5871. Base for the Grove lamp, 2024 model. ...
Part CB-8277. Cable for the Grove lamp, 2023 model. ...
Part SW-4307. Dimmer for the Ember lamp, 2024 model. ...
```

The right part is in 68th place. The model never sees it, so the best it can do is say that it can't find the part. No better prompt will fix that.

---

## Mental Model

This search compares meaning. An **embedding model** turns each text into a list of numbers, called a **vector**, so that texts about similar things get similar vectors. The search returns the texts whose vectors are closest to the question's.

![Asked "it's burnt out, how do I swap it", search by meaning puts the page Changing the bulb first. Asked "Do you have SH-4471?", it puts a base for another lamp first and the right part in 68th place.](./figures/two-questions.svg)

That works well when the customer describes a problem. A part number describes very little. The search gets a rough idea of it, but not enough to tell it from hundreds of numbers like it.

---

## Worked Example

We made up 400 spare parts and 23 help pages for the shop. Then we asked for every part by its number, and counted how often the right text was in the best five, because those are the ones the model sees.

### 1. Give every fact its own text

Our parts come as one long list. Long documents are cut into pieces before the search, and the simplest way is to cut every 500 characters. Here is one of the cuts:

```text
Arden lamp, 2026 model
SH-4417  Shade, White glass
------------ cut ------------
 $24
BS-1859  Base, White steel  $24
```

This does two kinds of harm:

- **The answer breaks.** The second piece doesn't say that BS-1859 fits an Arden. The next heading in that piece is for another lamp, so the model may name the wrong one. In our list, 157 of 400 parts lose their heading or part of their line. Letting each piece repeat the last 100 characters of the one before still leaves 87.
- **The search gets worse.** About 14 parts share one piece, and one vector has to stand for all of them. The right piece was in the best five for only 118 of 400 parts. The parts that the cut left whole did hardly better: 75 of 243.

So cut where the facts end, and let each text make sense alone:

```text
Part SH-4417. Shade for the Arden lamp, 2026 model. White glass. $24. In stock.
```

Now nothing is broken, and the right part is in the best five for 283 of 400.

### 2. Test with a shop of the real size

What about the other 117? We ran the same search in smaller shops. We also asked one question about each help page, in a customer's own words, such as "it's burnt out, how do I swap it":

| Parts in the shop | Asked by part number | In the customer's words |
| :--- | :--- | :--- |
| 10 | 10 of 10 (100%) | 21 of 23 |
| 50 | 47 of 50 (94%) | 20 of 23 |
| 100 | 87 of 100 (87%) | 20 of 23 |
| 200 | 158 of 200 (79%) | 19 of 23 |
| 400 | 283 of 400 (71%) | 19 of 23 |

Every new part is one more text that looks like the right one. The questions in the customer's words hardly notice. A demo with ten products won't show you this.

### 3. Look exact things up

```sql
SELECT * FROM parts WHERE number = 'SH-4471';
```

This finds all 400. But it needs the number exactly as the table has it. It finds nothing for "sh 4471", or for a whole sentence like "I dropped my lamp, do you still have SH-4471?" The next lesson adds a search that finds exact words inside a sentence, and combines it with search by meaning.

[Run it yourself](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/core/06-context-engineering-rag/lessons/01-why-naive-rag-fails/data). The vectors are saved, so you need no model. We made them with [bge-small-en-v1.5](https://huggingface.co/BAAI/bge-small-en-v1.5), a small model that runs on a laptop. Another model will give other numbers, so measure yours.

---

## Common Pitfalls

- **Judging only the final answer.** "I can't find that part" looks like a model problem. Look at the five texts first. If the right one isn't there, fix the search.
- **Trusting the score.** Our wrong first result scored 0.557. When we asked for SH-4417, the right part came first with 0.567. The score orders the results. It doesn't tell you whether any of them is right.
- **Cutting tables like prose.** A row without its heading can end up under the wrong one. Repeat the heading in every piece.

---

## Key Takeaway

> **Search by meaning finds what is similar, not what is exact, so test it with the names and numbers your customers type.**
