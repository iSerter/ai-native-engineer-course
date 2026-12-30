# Lab: two checks around the model

You give **Atlas Workspace** a limit for its prompts, and a larger model for the replies that a small one gets wrong. Read the lesson's [tutorial](../tutorial.md) first.

**You need** Node.js 22.18 or newer. The tests need no API key and no model.

`starter/` is the solution of the last lab. The new parts are already connected: `src/brief.ts` calls `fit`, `src/models.ts` calls `goodEnough`, and `src/llm/call.ts` calls `nextRoute`. For now, these three only do the simplest thing.

```bash
cd starter
npm install
npm test       # 15 of 56 tests fail
```

## Steps

1. `src/budget.ts`, **TODO 1:** choose the documents that fit into the window.
2. `src/llm/ollama.ts`, **TODO 2:** tell Ollama how large the window is.
3. `src/rules.ts`, **TODO 3:** decide whether a reply is good enough.
4. `src/llm/next.ts`, **TODO 4:** decide which model to ask next.

The tests have the same numbers. A few in `test/call.test.ts` and `test/server.test.ts` have none, because they check several parts together.

```bash
npm test             # all 56 pass
npm run typecheck
```

Compare with `solution/` when you're done.

## With a real model (optional)

Copy `.env.example` to `.env`, fill in what you have, and run `npm start`. The first line shows the models and their tiers. Keys that are already set in your terminal count too.

```bash
curl http://127.0.0.1:4000/briefs \
  -H "authorization: Bearer demo-mia" \
  -d '{"question": "Why do customers send lamps back?"}'
```

In the record, compare `planned_tokens` with `tokensIn`. The plan should be higher.

- **Cloud:** one key gives you a small and a large model of that provider. Most briefs should need only the small one and cost a small part of a cent. If the provider is down, the brief fails, because only a second key gives you another provider.
- **Local:** `OLLAMA_MODEL=<model>` for a model that you have downloaded. Its window is 8,192 tokens, set in `src/llm/routes.ts`. A larger window needs more memory. There is no second tier behind it.

To see the first check at work, replace `windowOf(routes)` in `src/main.ts` by `1800`, and ask again. There is no room for the document about returned lamps, and the answer says so in `notRead`. This needs a real model, because the saved replies are for all three documents.
