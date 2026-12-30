# Lab: Gating Prompt & Model PRs in GitHub Actions

> **Track:** TypeScript Full-Stack · **Target Video Length:** 4 min · **Kind:** Lab

## Why This Matters

Atlas likes to write "the main complaint", although no document says so. [The last lab](../01-deterministic-and-judge-eval-suite/tutorial.md) showed us that. So a colleague opens a pull request with one new line for the prompt:

```text
Don't say more than the document. Write "the main" or "most"
only if the document says so.
```

We ask all 30 questions six times with each version:

| | Old prompt | New line |
| :--- | ---: | ---: |
| Good briefs, of 180 | 117 | **132** |

15 more good briefs. Would you merge it?

Now ask "How many parcels were late in December?" All our notes are about November. The old version said "nothing found", six times out of six. The new one answers, five times out of six:

> No document gives a count of late parcels for December [D1].

That's true. But now it's an answer with a source, and Atlas shows it like a real finding. Something that always worked is broken, and the total hides it.

---

## Mental Model

![A pull request goes through four steps. Code looks if the change can matter. The old and the new version each answer 30 questions six times. The gate compares them question by question, and lets the pull request through or blocks it.](./figures/gate.svg)

[The core lesson](../../../../core/10-evals-datasets-regression/lessons/03-ci-regression-gates-for-prompts/tutorial.md) had this idea: compare **case by case**, and not two totals. Here we build it for Atlas. And we'll see that three runs, which were enough there, aren't enough here.

---

## Worked Example

Get the [lab folder](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/10-ci-eval-harness-ts/lessons/02-github-actions-eval-gate/lab). It has all runs, so you need no key.

```bash
cd starter && npm install
npm test          # 14 of 450 fail
npm run gate      # passed
```

### 1. Compare question by question (TODO 1)

```ts
broke: changes.filter((one) => one.before - one.after >= lost),
fixed: changes.filter((one) => one.after - one.before >= lost),
```

`before` and `after` count the good briefs for one question, from 0 to 6. We'll choose the number `lost` in step 3. Now the gate says:

```text
## Evals: BLOCKED
1 broke, 0 fixed. Good briefs: 117 of 180 with the old version,
132 of 180 with the new one.

How many parcels were late in December?   6 of 6   1 of 6
  the documents don't answer this, but it says something:
  "No document gives a count of late parcels for December [D1]."
```

A number starts a discussion about numbers. A question starts one about Atlas.

### 2. An eval that didn't happen (TODO 2)

What does the gate say if the new version has no runs at all? Nothing broke, so it passes. That's the most dangerous bug here, because it looks like success.

So `missing()` runs first. Each version needs six runs, and each run needs a result for all 30 questions. A brief that nobody has judged doesn't count as a result. And both versions need the same judge.

### 3. Test the gate with no change at all (TODO 3)

A gate that blocks good work will soon be switched off. So we ran the old prompt 12 times, and compared it with itself: six runs against the other six, in all 924 ways. Everything that is blocked here is a false alarm.

| A question broke if | Blocks the unchanged prompt | Blocks the new line |
| :--- | ---: | ---: |
| 1 of 1 good runs is lost | 100% | 100% |
| 2 of 3 are lost | 79% | 100% |
| 3 of 3 are lost | 15% | 51% |
| 4 of 6 are lost | 18% | 100% |
| **5 of 6 are lost** | **3%** | **100%** |

In the core lesson, three runs were enough, because the model only had to choose one of five words. Here it writes whole sentences. In our 12 runs, 19 of the 30 questions were sometimes good and sometimes not. With three runs, we either block most changes that change nothing, or let the new line through half of the time.

So we need six runs, and five have to be lost. That has a price: a question that was good only four times can't lose five. With the old prompt, that's 15 of our 30 questions. All of them could get worse, and this rule would say nothing.

So there is a second rule, for the total. Against itself, the old prompt never lost more than 14 of 180 good briefs. If a new version loses 20, the gate blocks it too.

Don't trust the 3% too much. All comparisons use the same 12 runs, and we chose the rule after we had seen them. Measure it again with your own app: `npm run gate:same`.

### 4. Run it on every pull request

```yaml
# shortened, the whole file is in the lab
on: pull_request     # no paths filter here
jobs:
  changed:
    steps:
      - run: git diff --name-only --no-renames HEAD^1 HEAD |
             node evals/changed.ts >> "$GITHUB_OUTPUT"
  evals:
    needs: changed
    if: needs.changed.outputs.needed == 'true'
```

GitHub checks out your pull request [as it would look after the merge](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#pull_request). So `HEAD^1` is the main branch, if you fetch two commits (`fetch-depth: 2`). We put it into a second folder, and ask both versions in the same job:

```yaml
- run: |
    git worktree add ../old HEAD^1
    cp -R evals seed ../old/
    cp prompts/judge.md ../old/prompts/judge.md
- run: node evals/main.ts --live --runs=6 --save=new-runs.json
- run: node evals/main.ts --live --runs=6 --save=…/old-runs.json
  working-directory: ../old
- run: node evals/gate.ts old-runs.json new-runs.json
       >> "$GITHUB_STEP_SUMMARY"
```

The two `cp` lines give both versions the same exam. If the pull request adds a question and its document, the old version has to answer it too.

One comparison makes about 2,000 calls, so a few will fail. The evals ask again after a short wait. If that doesn't help, the brief has no result, and `missing()` blocks.

Not every change needs this. One comparison cost about 50 cents when we measured it through Claude Code, at December 2026 prices. `changed.ts` has a list of folders that **can't** matter, such as `web/`. Everything else runs the evals, also a file that nobody has thought about.

Make both jobs required. If `changed` crashes, `evals` is skipped, and GitHub [counts a skipped job as a success](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/collaborating-on-repositories-with-code-quality-features/troubleshooting-required-status-checks).

### 5. And the new line?

Read the briefs, and you find more. The line doesn't even help with our first question: Atlas now mostly writes "the **largest** complaint topic", and all six briefs are still stopped. And "Which delivery company do we use?" fell from 6 to 4 good briefs, with the same kind of answer as December. That's too little for the gate, but not for a person.

So our colleague tries another line. Or the team decides that 15 more good briefs are worth it. Then they add the question to `evals/accepted.json`, with the reason:

```json
[{ "id": "december", "why": "15 more good briefs. We'll fix this one next." }]
```

Now the check is green, and everybody can read why. The gate doesn't decide what is best. It makes sure that somebody does.

You can [read all replies](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/10-ci-eval-harness-ts/lessons/02-github-actions-eval-gate/data), and compute every number here again.

---

## Common Pitfalls

- **Changing the rule until it passes.** Choose it with runs of the unchanged version, before you look at a pull request.
- **A new judge for the new version.** If a pull request changes the model of the app, the judge must stay the same. That's why the workflow sets `JUDGE_MODEL`. The judge still uses the code in `src/llm`, so change that folder in a pull request of its own.
- **A pipe that hides the error.** With `node evals/gate.ts … | tee report.md`, the step can be green although the gate has blocked. GitHub looks at the last command, unless you set [`shell: bash`](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#jobsjob_idstepsshell).

---

## Key Takeaway

> **Compare the old and the new version question by question, and test your gate with a change that changes nothing.**
