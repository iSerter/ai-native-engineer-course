# Lab: sort the results again, and send only a few

A second model sorts what the search found, and the documents get a fixed part of the prompt. Read the lesson's [tutorial](../tutorial.md) first.

**You need** Node.js 22.18 or newer and about 3 GB of free memory for the tests. You need no API key, no model and no Docker.

`starter/` is the solution of the last lab. New in it:

- `src/rerank.ts`: saved scores of a real model, [ms-marco-MiniLM-L6-v2](https://huggingface.co/cross-encoder/ms-marco-MiniLM-L6-v2), for the questions of this lab. The function that uses them does nothing yet.
- `src/library.ts`: the search finds up to 20 texts, and gives them to that function.
- `src/brief.ts`: a brief gets five documents, not ten.
- `demo/measure.ts`: counts the best three and the best five, before and after sorting.

```bash
cd starter
npm install
npm test           # 13 of 193 tests fail
npm run measure
```

In the starter, `npm start` works, but some briefs fail until TODO 1 is done. The saved replies were made from sorted results.

## Steps

1. `src/rerank.ts`, **TODO 1:** sort by score. If the model is slow or down, keep the order of the search.
2. Run `npm run measure`, and look at the row SH4471.
3. `src/words.ts`, **TODO 2:** give the models the spelling of the documents. Measure again.
4. `src/budget.ts`, **TODO 3:** give the documents a limit.

The tests have the same numbers.

```bash
npm test             # all 193 pass
npm run typecheck
```

Compare with `solution/` when you're done.

## Ask your own questions (optional)

A question without saved scores keeps the order of the search, and the demo says so. To get scores for any question, run the model on your computer. Together with the one for the vectors, it's a download of about 60 MB. The library that runs them is much larger, several hundred MB on the disk:

```bash
npm install @huggingface/transformers
EMBED=local RERANK=local npm run search -- "can I pay with my phone?"
```

`npm start` takes the same two settings. To begin with an empty database, stop Atlas and delete the folder `atlas-data`.
