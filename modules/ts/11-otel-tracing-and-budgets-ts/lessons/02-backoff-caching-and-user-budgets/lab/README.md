# Lab: a rush, a limit and a cache for Atlas

On Monday morning, everybody asks at once. In this lab, Atlas learns to wait, to count tokens, and to use an answer again. Read the lesson's [tutorial](../tutorial.md) first.

**You need** Node.js 22.18 or newer, and about 3 GB of free memory for the tests. You need no API key and no model.

`starter/` is the solution of the last lab. New in it:

- `src/llm/pause.ts`: how long to wait after a `429`. `src/llm/call.ts` uses it.
- `src/limit.ts`: how many tokens a person can use in a day. It replaces the old limit, which counted briefs in memory.
- `src/cache.ts`: replies that Atlas can use again.
- `demo/rush.ts`: 40 questions at the same moment, and a provider with a limit. That's `npm run rush`.
- `src/llm/call.ts` also knows more names for "no money left".
- `demo/alike.ts`: how similar are two questions? That's `npm run alike`.
- Two new tables, `usage` and `readings`, and a column `tokens` in the table `reports`.

```bash
cd starter
npm install
npm test           # 17 of 490 tests fail
npm run rush       # 10 of 40 people get an answer
```

## Steps

1. **TODO 1:** wait after a `429`, if there is time. In `src/llm/pause.ts`, `pauseFor()`.
2. **TODO 2:** give each person a number of tokens for a day. In `src/limit.ts`, `reserve()` and `settle()`.
3. **TODO 3:** make the key of the cache. In `src/cache.ts`, `keyOf()`.

The tests have the same numbers.

```bash
npm test             # all 490 pass
npm run rush         # with a pause and a random part, all 40 get an answer
npm run typecheck
```

Compare with `solution/` when you're done.

## Try it yourself

- Run `npm start`, and ask "What do our customers say about delivery?" twice. Look at the two records in the terminal: has the second one a time for the `model`? Without a key, type the question exactly like this, because the saved search results know only this text.
- Change `PEOPLE` in `demo/rush.ts` to 80. How many get an answer now? A pause can't make the provider faster. What else could you do with so many questions?
- Can a similar question use the same answer? Install the model that compares them with `npm install @huggingface/transformers`, and run `npm run alike`. It downloads 34 MB.
