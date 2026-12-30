# Lab: check it, change it, take it back

Each sentence of a brief gets a button that opens its document, with the quote marked. Mia can change or remove a sentence, and take that back. Read the lesson's [tutorial](../tutorial.md) first.

**You need** Node.js 22.18 or newer, a browser, and about 3 GB of free memory for the tests. You need no API key, no model and no Docker. The reply is a saved one.

`starter/` is the solution of the last lab. New in it:

- `src/proof.ts`: what code can say about a sentence, its quote and its document.
- `src/briefs.ts`: keeps the finished briefs in the database, with every version.
- `src/server.ts`: `GET /briefs/:id` and `GET /documents/:id` open a brief or a document. `POST /briefs/:id` changes a brief.
- `web/Sentences.tsx` and `web/Source.tsx`: the sentences with their buttons, and one sentence next to its document.
- `demo/numbers.ts`: looks for doubtful numbers in 34 real sentences.

```bash
cd starter
npm install
npm test           # 17 of 366 tests fail
npm start          # then open http://127.0.0.1:4000/login/mia and ask
```

Click on `[D1]` behind the first sentence. It says "about 22% of messages". The page sees no problem with that. Now change the sentence. The Undo button stays grey: the old text is overwritten.

## Steps

1. **TODO 1:** find the quote in the document. In `src/proof.ts`, `findQuote()`.
2. **TODO 2:** find the numbers that the document doesn't have. In `src/proof.ts`, `unknownNumbers()`.
3. **TODO 3:** keep every version. In `src/briefs.ts`, `add()` and `undo()`.

The tests have the same numbers.

```bash
npm test             # all 366 pass
npm run typecheck
npm run numbers
```

Compare with `solution/` when you're done.

## Try it yourself

Start the app again after each change to the code.

- Change a sentence, and reload the page. The address has the ID of the brief, so your change is still there.
- Open the same address in a second window. Change a sentence in the first window, and then one in the second. The second window gets the newest version, and nothing is overwritten.
- Write a number into a sentence that isn't in the document. The page points at your numbers too.
- Start a change, and remove the same sentence in a second window. The page keeps what you have typed.
- Open `http://127.0.0.1:4000/documents/D4`. Mia may not read this document, so the answer is the same as for a document that doesn't exist.

With an API key in `.env`, any question works. See `.env.example`.
