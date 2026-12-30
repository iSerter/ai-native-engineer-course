# Lab: a registry for tools

You build the part of Atlas Workspace that stands between a model and your data. Read the lesson's [tutorial](../tutorial.md) first.

**You need** Node.js 22.18 or newer. The tests need no API key and no model.

`starter/` is the solution of the last lab with a new feature: Mia can ask for drafts of tasks, and a model uses three tools to write them. Already there:

- `src/assistant.ts`: the loop. It asks the model for the next step, runs the tools, and sends the answers back.
- `src/llm/`: tool calls in the format of each provider.
- `replies/assistant.json`: the steps that Claude Haiku 5.5 took in a real run.

```bash
cd starter
npm install
npm test       # 8 of 112 tests fail
```

## Steps

1. `src/tools/workspace.ts`, **TODO 1:** read only what this person can read, and draft only with a real quote.
2. `src/tools/registry.ts`, **TODO 2:** check the arguments, and never throw.
3. `src/tools/registry.ts`, **TODO 3:** run the reads together and the writes in order.

The tests have the same numbers. After TODO 1 alone, one more test fails and a request gives you a `502`: your tools now throw, and nothing catches it until TODO 2.

```bash
npm test             # all 112 pass
npm run typecheck
```

Compare with `solution/` when you're done.

## Try it

```bash
npm start
```

In a second terminal:

```bash
curl -s http://127.0.0.1:4000/tasks -H "authorization: Bearer demo-mia" \
  -d '{"request":"Read our documents and draft every task that is worth doing."}'
```

You get five drafts. Now look at the record in the first terminal. In the starter, every tool says `"ok"`, also the one that gave away the document D4. After TODO 1 and 2, three of them say `"problem"`.

Without a key there are saved steps for this one request only.

## With a real model (optional)

As in the last labs: copy `.env.example` to `.env`, fill in what you have, and run `npm start`. Then you can ask for anything. We checked the formats of the tool calls against the providers' documentation, and not against the real services.
