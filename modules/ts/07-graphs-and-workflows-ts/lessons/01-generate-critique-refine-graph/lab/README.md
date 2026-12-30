# Lab: a writer, a critic, and an end

One model writes a report, code checks it, and a second model looks for statements that say too much. Read the lesson's [tutorial](../tutorial.md) first.

**You need** Node.js 22.18 or newer and about 3 GB of free memory for the tests. You need no API key, no model and no Docker.

`starter/` is the solution of the last lab. New in it:

- `src/report.ts`: the workflow with LangGraph.js, and `POST /reports`.
- `src/draft.ts`: what code checks in a draft.
- `src/report-models.ts` and `prompts/`: the writer and the critic.
- `replies/reports.json`: what a real writer and a real critic answered to four questions.
- `demo/critics.ts`: plays back 30 real runs with two critics.

```bash
cd starter
npm install
npm test           # 6 of 211 tests fail
npm run critics
```

## Steps

1. Look at the run that never ended, in `npm run critics`.
2. `src/draft.ts`, **TODO 1:** check the numbers of every statement.
3. `src/report.ts`, **TODO 2:** end the loop after three rounds.
4. `src/report.ts`, **TODO 3:** send the best draft, and keep it when a step fails.

The tests have the same numbers.

```bash
npm test             # all 211 pass
npm run typecheck
```

Compare with `solution/` when you're done.

## Try it

```bash
npm start
curl http://127.0.0.1:4000/reports -H "authorization: Bearer demo-mia" \
  -d '{"question":"What went wrong for our customers in November?"}'
```

The record in the first window shows the rounds: `"rounds":["critic: 1","ok"]`. Ask `/briefs` the same question to see what the report was made from.

Mia may ask for three briefs or reports a day. Restart Atlas to begin a new day. There are saved reports for these questions:

- What went wrong for our customers in November?
- What do our customers say about delivery?
- Why do customers send lamps back?
- What do late parcels cost us, and what are we doing about it?

With a key or a local model in `.env`, real models write and criticize. A report then takes up to six more steps than a brief, and each step can take two calls.
