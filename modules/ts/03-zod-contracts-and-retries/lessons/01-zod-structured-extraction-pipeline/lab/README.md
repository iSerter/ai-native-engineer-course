# Lab: one contract for the reply

You describe the model's reply once, with [Zod](https://zod.dev), and use that for the types, the schema and the check. Read the lesson's [tutorial](../tutorial.md) first.

**You need** Node.js 22.18 or newer. The tests need no API key and no model.

`starter/` is the solution of the last lab with some code moved. The instructions are in `prompts/brief.md` now, and `src/model.ts` puts them together with the schema. Zod is the first package that the app needs to run.

```bash
cd starter
npm install
npm test       # 11 of 66 tests fail
```

## Steps

1. `src/schema.ts`, **TODO 1:** find the rules that would get lost on the way to the model, and put them into words.
2. `src/contract.ts`, **TODO 2:** add the rules and descriptions to the contract.
3. `src/llm/ollama.ts`, **TODO 3:** show the schema to local models.
4. `src/model.ts`, **TODO 4:** give everything that shapes a reply one version.

The tests have the same numbers. Keep this order: without TODO 1, the app refuses to start with the rules of TODO 2.

```bash
npm test             # all 66 pass
npm run typecheck
```

Compare with `solution/` when you're done. To see the schema that goes to the model, run this in the folder:

```bash
node -e 'import("./src/model.ts").then((m) => console.log(m.VERSION, JSON.stringify(m.SCHEMA, null, 2)))'
```

Change a word in `prompts/brief.md` and run it again. The version is a different one. Yours can also differ from the one in the solution, because it depends on how you put the three parts together before you hash them.

## With a real model (optional)

As in the last lab: copy `.env.example` to `.env`, fill in what you have, and run `npm start`. The record of each brief now has a `version`. We checked the schema against the providers' documentation, and not against the real services.
