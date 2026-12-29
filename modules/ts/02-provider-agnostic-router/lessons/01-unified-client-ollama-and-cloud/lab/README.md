# Lab: one client for Ollama and the cloud

You connect **Atlas Workspace** to real models: two in the cloud and any model on your own computer. Read the lesson's [tutorial](../tutorial.md) first.

**You need** Node.js 22.18 or newer. The tests need no API key and no model.

`starter/` is the solution of the last lab plus the folder `src/llm/`. The adapter for Anthropic is finished, and so is the code that sends a request (`ask` in `src/llm/call.ts`).

```bash
cd starter
npm install
npm test       # 11 of 41 tests fail
```

## Steps

1. Read `src/llm/types.ts` and `src/llm/anthropic.ts`. Then compare them with `replies/providers/anthropic.json`. It has one expected request and the saved replies.
2. `src/llm/openai.ts`, **TODO 1:** the adapter for OpenAI.
3. `src/llm/ollama.ts`, **TODO 2:** the adapter for Ollama.
4. `src/llm/call.ts`, **TODO 3:** ask the next model when one fails, and report every attempt.

The tests for TODO 1 and 2 are the same function, called once for each provider. The remaining tests turn green when all three TODOs are done.

```bash
npm test             # all 41 pass
npm run typecheck
```

Compare with `solution/` when you're done.

## With a real model (optional)

Copy `.env.example` to `.env`, and fill in what you have. Git ignores `.env`. Then run `npm start`. The first line shows which models it will ask. Keys that are already set in your terminal count too.

- **Cloud:** `ANTHROPIC_API_KEY` for Claude Haiku 5.5, `OPENAI_API_KEY` for GPT-6 Luna. With both, the second is asked when the first fails. Each brief costs a small part of a cent.
- **Local:** `OLLAMA_MODEL=<model>` for a model that you have downloaded with [Ollama](https://ollama.com). Then no cloud route is used. Ollama also has [cloud models](https://docs.ollama.com/cloud/models), and their names end in `cloud`. The lab refuses those names. To switch them off everywhere, set `OLLAMA_NO_CLOUD=1` for Ollama.

A local model has 8.5 seconds for a brief. Choose a small one, and load it first with `ollama run <model>`. If you need longer, raise `timeoutMs` in `src/llm/routes.ts` and also `DEADLINE_MS` in `src/server.ts`.

```bash
curl http://127.0.0.1:4000/briefs \
  -H "authorization: Bearer demo-mia" \
  -d '{"question": "Why do customers send lamps back?"}'
```

The record in the first terminal shows every attempt. We tested the adapters against the documented formats and a stand-in server, not against the real services. So try yours once before you rely on it.
