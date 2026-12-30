# Lab: a gate for prompts

A colleague wants to add one line to the prompt of Atlas. In this lab, you build the check that says if the pull request may be merged. Read the lesson's [tutorial](../tutorial.md) first.

**You need** Node.js 22.18 or newer, and about 3 GB of free memory for the tests. You need no API key, no model, no Docker and no GitHub account. The runs are saved ones.

`starter/` is the solution of the last lab. New in it:

- `evals/compare.ts`: compares two versions. This is where you work.
- `evals/gate.ts`: writes the report, and ends with an error if the gate blocks. That's `npm run gate`.
- `evals/gate-report.ts`: tests the rule of the gate. That's `npm run gate:same`.
- `evals/changed.ts`: says if a change can make the briefs different at all.
- `evals/accepted.json`: questions that may get worse, because the team wants the change anyway. It's empty.
- `evals/saved/*-runs.json`: 12 runs with the old prompt, and 6 with the new line. Each run has all 30 questions.
- `.github/workflows/evals.yml`: runs all this on a pull request.

```bash
cd starter
npm install
npm test           # 14 of 450 tests fail
npm run gate       # passed: 117 good briefs with the old version, 132 with the new one
```

The gate lets the new line through. But it breaks a question that always worked.

## Steps

1. **TODO 1:** compare question by question. In `evals/compare.ts`, `compare()`.
2. **TODO 2:** notice an eval that didn't really happen. In the same file, `missing()`.
3. **TODO 3:** test the gate with a change that changes nothing. In the same file, `falseAlarms()`.

The tests have the same numbers.

```bash
npm test             # all 450 pass
npm run gate         # BLOCKED
npm run gate:same    # how often is this rule wrong?
npm run typecheck
```

Compare with `solution/` when you're done.

## Try it yourself

- Change `LOST` in `evals/compare.ts` to 4, and run `npm run gate` again. Which questions are fixed now? And how often would this rule block an unchanged prompt?
- Accept the December question in `evals/accepted.json`. What does the report say now?
- Delete one outcome from `evals/saved/new-runs.json`. What does the gate say?
- With an API key: write a line for `prompts/brief.md` that stops "the main complaint", and doesn't break the December question. It isn't easy.

## On GitHub

1. Copy your finished folder into a repository of its own. GitHub only reads workflows from the `.github` folder at the top.
2. Add your key as a [repository secret](https://docs.github.com/en/actions/security-for-github-actions/security-guides/using-secrets-in-github-actions) with the name `ANTHROPIC_API_KEY`.
3. Make `changed` and `evals` [required checks](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches#require-status-checks-before-merging) of your main branch.

One comparison asks each of the 30 questions 12 times. With Claude Haiku 5.5, that cost about 50 cents when we measured it through Claude Code, judge included, at December 2026 prices.

If a call fails, the evals ask again, up to two times. If the provider is down, the gate blocks after a few minutes and says what is missing. Then start the job again.

If a new question needs a new document, put the document into `seed/shop.json`. The workflow copies this folder to the old version too.

A pull request can change the gate itself. So a person has to read every change in `evals/`, `prompts/judge.md` and `.github/`.

We ran the commands of this workflow in a test repository on our own computer, with a small server in place of the model. We checked the file with [actionlint](https://github.com/rhysd/actionlint). We haven't run it on GitHub with a real key.
