# Core module 6: Context Engineering & Modern RAG

**Status:** In progress. Lessons 1 and 2 are in review; lesson 3 is being written. Follows [`core/05-mcp-interop`](./05-mcp-interop.md).

## Lessons

Tutorials, figures and slides for 4 lessons, written in this order with the `write-lesson` skill.

| Lesson | Title | Length | The failure to open with (suggestion) |
| :--- | :--- | :---: | :--- |
| `01-why-naive-rag-fails` | Why Naive Chunking + Vector Search Fails | 3 min | Search by meaning returns pages about shades in general and misses the one page with that part number. |
| `02-hybrid-retrieval-bm25-and-vectors` | Hybrid Retrieval: BM25 + Vectors + RRF | 4 min | Keyword search finds the part number but misses “the glass bit on top”. Neither is enough alone. |
| `03-metadata-filtering-and-reranking` | Metadata Filtering & Cross-Encoder Reranking | 4 min | The right page is found, but for last year's lamp, and it sits in ninth place. |
| `04-context-budgeting-and-memory-pruning` | Context Budgeting, Deduplication & Tool Pruning | 3 min | Everything that might help is put in the prompt, and the one useful line is lost in it. |

**Running example (suggestion):** A help assistant for the lamp shop. A customer asks for a replacement shade by its part number.

## Check before writing

- A small real document set and real searches, so every ranking shown was measured.
- The Reciprocal Rank Fusion sum, done by a script.
- PostgreSQL's built-in text ranking is not BM25. Say so if the lesson uses it.

## Done when

- All 4 lessons meet the checklist in [the task list](../README.md) and are `in_review`.
- Read one after the other, they use the same example, names and numbers.
- The labs that build on them can start: `ts/06-hybrid-rag-pgvector-ts`, `py/06-hybrid-rag-reranking-py`, `go/06-pgx-pgvector-retrieval-go`.
