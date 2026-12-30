# Lab: Hybrid BM25 + pgvector Search with Drizzle

> **Track:** TypeScript Full-Stack · **Target Video Length:** 5 min · **Kind:** Lab

## Why This Matters

Three customers dropped their lamp. They all need the same glass shade, part SH-4471, and it's in stock:

```text
do you still have SH-4471?     found
do you still have SH 4471?     not found
do you still have SH4471?      not found
```

From [the core lesson](../../../../core/06-context-engineering-rag/lessons/02-hybrid-retrieval-bm25-and-vectors/tutorial.md) we know that search by words is the one that finds part numbers. So we built it in PostgreSQL, and asked for 100 parts in each spelling. How often is the right part in the best five?

| The customer writes | By words | By words and meaning |
| :--- | :--- | :--- |
| SH-4471 | 100 of 100 | 100 of 100 |
| SH 4471 | **0 of 100** | 39 of 100 |
| SH4471 | **0 of 100** | 15 of 100 |

There is no error. The search returns five other documents, and the customer buys the shade somewhere else.

---

## Mental Model

A search by words doesn't compare your texts. It compares **words**, and first it has to decide what a word is. Ask PostgreSQL:

| Text | The words that PostgreSQL sees |
| :--- | :--- |
| SH-4471 | `sh` and `-4471` |
| SH 4471 | `sh` and `4471` |
| SH4471 | `sh4471` |

It takes the hyphen for a minus sign. For us, these three are one part. PostgreSQL can't know that, so we tell it, with one small function that both sides go through:

![The document's SH-4471 and the question's SH 4471 both go through asWords. Both come out as SH4471, so they match.](./figures/same-word.svg)

If only one side goes through it, not even SH-4471 finds SH-4471.

---

## Worked Example

Get the [lab folder](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/06-hybrid-rag-pgvector-ts/lessons/01-hybrid-search-pgvector-drizzle/lab). It needs no Docker: [PGlite](https://pglite.dev) runs PostgreSQL inside Node.

```bash
cd starter && npm install
npm test            # 6 of 180 fail
npm run measure     # the table above, by words only
```

### 1. Give the search its own column

The documents were a list in a file. Now they are a table, and each row has three forms of the same text (shortened):

```ts
export const documents = pgTable("documents", {
  id: text().primaryKey(),
  team: text().notNull(),
  title: text().notNull(),
  text: text().notNull(),                            // for people and models
  words: text().notNull(),                           // for search by words
  embedding: vector({ dimensions: 384 }).notNull(),  // for search by meaning
});
```

The model that writes the answer still reads "SH-4471" in `text`. Only the search sees `words`.

PostgreSQL's own `ts_rank` [isn't BM25](https://www.postgresql.org/docs/current/textsearch-controls.html#TEXTSEARCH-RANKING). So we use the extension [pg_textsearch](https://github.com/timescale/pg_textsearch). It adds a new kind of index, and Drizzle takes its name as a text:

```ts
index("documents_words").using("bm25", table.words)
  .with({ text_config: "'simple'" })
```

### 2. Write part numbers as one word

```ts
const PART_NUMBER =
  /\b(SH|BS|SW|CB|RG)[\s\-\u2010-\u2015]{0,3}(\d{4})\b/gi;

export const asWords = (text: string) =>
  text.replace(PART_NUMBER, "$1$2");
```

The odd codes are the other dashes that phones and word processors like to insert. `asWords` fills the column `words`, and it also prepares each question.

### 3. Filter inside the search

Mia may only find documents of Mia's team. The starter takes the best ten, and then removes the others. That is safe, but look what happens when the managers write 200 notes about late parcels, and Mia searches for "late parcels":

```text
filter after the search:   nothing
filter inside the search:  D1, H19
```

All ten places went to notes that Mia can't read. So the team belongs in the query:

```sql
SELECT id, words <@> to_bm25query('late parcels', 'documents_words') AS score
FROM documents WHERE team = 'support'
ORDER BY score LIMIT 10
```

`<@>` gives the BM25 score below zero, so the best one comes first.

### 4. Merge by place, in one query

The search by meaning looks the same, with pgvector's `<=>`, the distance between two vectors. Then we [merge both lists by place](../../../../core/06-context-engineering-rag/lessons/02-hybrid-retrieval-bm25-and-vectors/tutorial.md) (shortened):

```sql
WITH by_words AS (…), by_meaning AS (…),
  merged AS (
    SELECT id, sum(1.0 / (60 + place)) AS points
    FROM (SELECT * FROM by_words
          UNION ALL SELECT * FROM by_meaning) AS lists
    GROUP BY id)
SELECT id, team, title, text FROM merged JOIN documents USING (id)
ORDER BY points DESC, id LIMIT 5
```

The vector of a question comes from a model, and that service can be slow or down. We wait one second for it. After that, `by_meaning` stays empty, and the search by words goes on alone.

### 5. Measure again

```bash
npm run measure
```

| The customer writes | By words | By words and meaning |
| :--- | :--- | :--- |
| SH-4471 | 100 of 100 | 100 of 100 |
| SH 4471 | **100 of 100** | **100 of 100** |
| SH4471 | **100 of 100** | **100 of 100** |
| in their own words, such as "how long until it gets here" | 13 of 23 | 17 of 23 |

The last row shows why we keep both searches. It also shows that six questions still don't get their page. The next lab works on that. (The core lesson counted 12 and 18. It has its own rule for splitting words.)

---

## Common Pitfalls

- **Joining too much.** A rule for "two letters, then four digits" also turns "in 2026" into one word. Use only the prefixes that your shop really has.
- **Writing everything again at every start.** Our first version did this, and from the second start on, two results changed places. BM25 can go on counting the old versions of a row for a while. Write only the rows that have changed.
- **Forgetting who else is in the index.** BM25 counts how rare a word is over all teams. Mia never sees a note of the managers, but their notes can change the order of Mia's results.
- **Logging the error of a failed query.** Drizzle's message contains the SQL and every value, so a customer's question or a token ends up in your log. `src/errors.ts` keeps only PostgreSQL's code for the problem.

---

## Key Takeaway

> **Decide what counts as a word, and write it the same way in the text and in the question.**
