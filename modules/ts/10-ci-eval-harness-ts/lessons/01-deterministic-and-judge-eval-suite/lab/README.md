# Lab: check what the model writes

Atlas has 406 green tests. They check our code, with saved replies. In this lab, you check the replies. Read the lesson's [tutorial](../tutorial.md) first.

**You need** Node.js 22.18 or newer, and about 3 GB of free memory for the tests. You need no API key, no model and no Docker. The replies are saved ones.

`starter/` is the solution of the last lab. New in it is the folder `evals/`:

- `cases.json`: 30 questions with what we know about the right answer. 8 of them have no answer in the documents.
- `labels.json`: 100 sentences that we have read and labelled.
- `saved/`: what a real model replied to the 30 questions, three times each, and what a real judge said about each sentence.
- `run.ts`: makes each brief with the code of the app, and sends it through both tiers.
- `main.ts` and `judge-report.ts`: the commands `npm run evals` and `npm run judge`.

```bash
cd starter
npm install
npm test           # 12 of 428 tests fail
npm run evals      # 30 of 30 briefs are good, three times
```

That's too good to be true. So far, the evals find nothing.

## Steps

1. **TODO 1:** check the facts. In `evals/checks.ts`, `problemsOf()`.
2. **TODO 2:** count the votes of the judge. In `evals/judge.ts`, `tooMuch()`.
3. **TODO 3:** compare the judge with people. In `evals/trust.ts`, `testJudge()`.

The tests have the same numbers.

```bash
npm test             # all 428 pass
npm run evals        # 20, 21 and 19 of 30 are good
npm run judge        # how often is the judge right?
npm run typecheck
```

Compare with `solution/` when you're done.

## Try it yourself

- Read the briefs that the judge has stopped. Do you agree each time?
- Let one no be enough: in `tooMuch()`, use `some` instead of `every`. How many good sentences does the judge stop now?
- Add a case for a question that your own users ask, to `cases.json`. There is no saved reply for it, so you need a model.

## With a real model

With an API key in `.env`, `npm run evals -- --live` asks real models, once for each question. See `.env.example`. With Claude Haiku 5.5, one run cost us less than 5 cents, judge included, at December 2026 prices. `npm run judge -- --live` tests the judge.

The judge is always one model, and the first line says which. If it doesn't answer, the brief is counted as "not judged", and the command ends with an error.

If you change `prompts/judge.md` or the model of the judge, run `npm run judge -- --live` before you believe any result.
