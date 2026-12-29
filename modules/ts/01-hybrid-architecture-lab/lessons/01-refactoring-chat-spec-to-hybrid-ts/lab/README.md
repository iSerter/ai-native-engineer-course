# Lab: from a chat prompt to TypeScript

You turn the first version of **Atlas Workspace** into code that you can test. Read the lesson's [tutorial](../tutorial.md) first.

**You need** Node.js 22.18 or newer. No API key, and no model.

```bash
cd starter
npm install
npm start      # the chat version: its whole prompt, and a saved answer
npm test       # all 14 tests fail. That's your job.
```

## Steps

Work through the `TODO`s in this order. Steps 1 to 3 each have a test with the same number. The other 11 turn green in step 4, when everything comes together.

1. `src/rules.ts`, **TODO 1:** `readableBy` returns only the documents of the person's own team.
2. `src/rules.ts`, **TODO 2:** `DailyLimit` counts briefs for each person and day. Check and count in the same step, without an `await` between them.
3. `src/rules.ts`, **TODO 3:** `quoteIn` finds a quote in a text. Compare whole words, so that "1 of 18" isn't found in "41 of 180". Ignore capitals, spacing, punctuation and the kind of apostrophe, and refuse quotes of one word.
4. `src/brief.ts`, **TODO 4 to 6:** put it together: check, ask the model, check again.

What counts as one of the three briefs? A failed model call doesn't. "Nothing found" does, because the model did its work.

Then make `src/main.ts` call `createBrief` with `savedModel()`, and delete `src/chat.ts`.

```bash
npm test             # all 14 pass
npm run typecheck
```

Compare with `solution/` when you're done. In the solution you can also run:

```bash
npm start -- mia "Why do customers send lamps back?"
```

```text
Nine returned lamps had a cracked shade [D3]. Seven returned lamps were too tall [D3]. Six returned lamps were the wrong item [D3].
Based on: D3
Missing: …
```

Each `npm start` begins with a new count, so you see the daily limit only in the tests. The next lab adds a server that keeps running. The saved replies are Mia's, so `npm start -- omar` fails on purpose.

## With a real model (optional)

The saved replies in `replies/` came from Claude Haiku 5.5. To use a local model, install [Ollama](https://ollama.com), get a model that supports structured outputs, and name it:

```bash
OLLAMA_MODEL=<model> npm start -- mia "Why do customers send lamps back?"
```

Module 2 builds a proper client for local and cloud models.
