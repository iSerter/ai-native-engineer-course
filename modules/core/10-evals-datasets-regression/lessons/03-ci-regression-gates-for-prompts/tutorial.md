# Running AI Evals in CI Before Merging Changes

> **Track:** Core Architecture · **Target Video Length:** 4 min · **Kind:** Concept

## Why This Matters

Our service now reads messages with Claude Haiku 5.5. It gets nearly all of [our 80 test cases](../01-building-golden-datasets/tutorial.md) right, but two unclear messages were read as `damaged`. Those are two wrong refunds. So a colleague adds one line to the prompt:

```text
If you aren't completely sure, answer unclear.
```

They run the 80 cases once with each version:

| | Old prompt | New line |
| :--- | ---: | ---: |
| Wrong refunds | 2 | **0** |
| Right in total | 76 of 80 | 74 of 80 |

No more wrong refunds, and the total hardly moved. It looks ready to merge.

It isn't. With the new line, five of the 17 customers with a broken lamp are now `unclear` and have to wait for a person. With the old one, it was one.

---

## Mental Model

A total can hide a trade: some cases get better, others get worse. So don't compare two totals. Compare the versions **case by case**.

And a model can answer the same message differently tomorrow. So don't trust one run. Run each version several times:

![The 17 messages about broken lamps, three runs with each version. The old prompt misses two answers of 51. With the new line, the same messages fail again and again.](./figures/case-by-case.svg)

One cross in a column can be chance. A column that was right in most runs, and is now wrong in most, is a **regression**: something that worked is broken.

---

## Worked Example

### 1. Run it more than once

| | Old prompt | New line |
| :--- | ---: | ---: |
| Right in total, of 80 | 76, 78, 79 | 74, 73, 74 |
| Broken lamps found, of 17 | 16, 16, 17 | 12, 13, 12 |
| Wrong refunds | 2, 1, 1 | 0, 2, 1 |

Look at the last row. The line didn't even stop the wrong refunds. The zero in the first run was luck.

### 2. Compare case by case

```text
for each case:
  if most old runs were right and most new runs are wrong:
    broke.add(case)
  if most new runs pay wrongly and most old runs did not:
    new_wrong_refunds.add(case)

block if broke or new_wrong_refunds is not empty
block if a run is missing or has fewer than 80 answers
```

The last line matters. Without it, a job that got no answers at all finds nothing broken, and passes.

The report lists the messages, not only a number:

```text
BLOCKED: 0 fixed, 6 broke

broke    damaged   It came in pieces.
broke    damaged   Lovely colour, quick delivery. I only wish the foot
                   weren't in two halves.
...
warning  unclear   One of 3 runs paid a refund: You people sent me the
                   wrong colour and it's also in two pieces. ...
```

Now the discussion in the pull request is about real customers. Everybody can see that "It came in pieces" is a broken lamp. Five of the six are the columns in the picture. The sixth is a wrong item.

### 3. Run it when something changes

[Module 3](../../../03-structured-outputs-prompts/lessons/01-prompts-as-versioned-code/tutorial.md) put the prompt, the schema and the route into files. That pays off here, because a change to any of them is a pull request:

```yaml
on: pull_request            # no paths filter here
jobs:
  changed:                  # did the prompt, schema, route or cases change?
    ...
  evals:
    needs: changed
    if: needs.changed.outputs.evals_needed == 'true'
    ...
```

The `evals` job runs the 80 cases three times with the new version and three times with the one on `main`. In GitHub, make it a [required status check](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches#require-status-checks-before-merging), and don't let admins skip it.

Why not filter with `paths:`? Then the workflow doesn't start for other pull requests, their required check [stays "Pending"](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#onpushpull_requestpull_request_targetpathspaths-ignore), and they can never be merged. A job that is skipped by an `if` [counts as a success](https://docs.github.com/en/pull-requests/reference/status-checks). That's also why both jobs have to be required: if `changed` crashes, `evals` is skipped.

The six runs for one comparison cost us about 6 cents, at December 2026 prices.

### 4. Test the gate with no change at all

A gate that blocks good work will soon be switched off. So we ran the old prompt six times, and compared it with itself in every possible way: each run with each other run, and every split into three and three.

| Gate | Blocks the unchanged prompt |
| :--- | ---: |
| One run for each version | 10 of 30 pairs |
| Three runs, and one wrong refund is enough to block | 10 of 20 splits |
| Three runs, and it has to happen in most of them | **0 of 20 splits** |

The second row was our first idea. It sounds careful, but one unlucky answer blocks somebody who changed nothing. Now one wrong refund in three runs is a warning, and two block. This gate still stopped the new line in every combination we tried. But six runs are few, and four of them were identical, so 0 of 20 doesn't mean never. Do the same test with your own cases.

### 5. Sometimes the answer is no

We tried three other lines. One asked for fewer `unclear` answers, and we dropped it after a single run with seven wrong refunds. The other two ran three times, and both were blocked. One of them aims at the one message that the old prompt always got wrong, about a neighbour's lamp:

```text
The damage has to be on the customer's own lamp. If they write about somebody
else's lamp, or can't say if it arrived like this, answer unclear.
```

It fixed that message, and there were no wrong refunds in three runs. It also broke five others. One of them is "The base has a big dent in it. I want my money back."

So the old prompt stayed. That's a good result: no customer ever saw these regressions.

A person can still decide that a trade is worth it. Then write it down in the same pull request: which cases may break, and why. [Read all runs and the gate](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/core/10-evals-datasets-regression/lessons/03-ci-regression-gates-for-prompts/data). It needs no model.

---

## Common Pitfalls

- **"At least 90% must pass."** The worst run of the three blocked versions got 73 of 80, which is 91%. That gate would have merged them all.
- **Comparing with an old result.** The provider may have changed something since last month. Run the version on `main` again, in the same job.
- **Trying until it passes.** After ten attempts, one gets through by luck, or because it fits these 80 cases only. Before you merge, run it once on cases you kept back.
- **Giving the key to everybody.** The job needs an API key. GitHub [doesn't pass secrets](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#pull_request) to pull requests from forks, and that's good. After reading the code, a maintainer can push the branch to your own repository, and the job runs there. Don't switch to `pull_request_target` to get around this: it can give your secrets to code you haven't read.

---

## Key Takeaway

> **Run the old and the new version several times on the same cases, compare them case by case, and block the change if something that worked now fails.**
