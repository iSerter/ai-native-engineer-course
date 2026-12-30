# Lab: Cyclic Generate-Critique-Refine Workflow (LangGraph.js)

> **Track:** TypeScript Full-Stack · **Target Video Length:** 4.5 min · **Kind:** Lab

## Why This Matters

Mia asks Atlas what went wrong for our customers in November. The brief begins like this:

> Late parcels were the biggest complaint, mostly from floor lamp buyers [D1].

Atlas has checked the quote behind it, and the quote is real: "41 of 180 messages in November were about late parcels". But nobody knows what the other 139 messages were about. The sentence says more than the document, and our check of the quote can't see that.

A second model can. So we build a loop: one model writes, another one criticizes, and the writer tries again. We asked the critic, "Is it good enough to send?" This is a real run for another question of Mia's, "What do our customers say about delivery?" It's shortened, because the critic had five or six problems each time:

| Round | What happened |
| ---: | :--- |
| 1 | Critic: the report doesn't give the proportion, about 23% (one of five problems) |
| 2 | The writer adds "about 23%". Code: the number 23 is not in the documents |
| 3 | The writer takes it out. Critic: five other problems |
| 4 | Critic: the report doesn't state that 41 of 180 is about 23% (one of six) |
| 5 | The writer adds it again, and code rejects it again |
| 6 – 8 | The same once more, and then five other problems. Here we stopped it |

About the 23%, both are right. 41 of 180 is 23%, and in Atlas, a model may not add numbers of its own. So they can't agree on that. And without it, the critic still found something else every time. Each round costs money.

---

## Mental Model

![A model picks the documents for the brief. One model writes, code checks the numbers and sources, and a critic looks for statements that say too much. Both can send the draft back to the writer, for at most three rounds.](./figures/loop.svg)

- **The writer** gets the documents, and later also its last draft with a list of problems.
- **The check** is code. It finds what code can find, and it's free.
- **The critic** is a model. It reads only drafts that passed the check.
- **The way back** is code too. No model decides whether there is another round.

---

## Worked Example

Get the [lab folder](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/07-graphs-and-workflows-ts/lessons/01-generate-critique-refine-graph/lab).

```bash
cd starter && npm install
npm test            # 6 of 211 fail
npm run critics     # plays back the real runs
```

### 1. Ask the critic for one thing

"Good enough" has no end, because there is always something to add. So we ask a smaller question, and it's the one that we need an answer to:

```text
Quote every statement in the report that says more than the documents say,
and say why in one sentence.
If there is none, return an empty list. Don't comment on anything else.
```

We ran each critic 15 times with Claude Haiku 5.5, on three questions, for up to eight rounds:

| Question to the critic | Done in round 1 | Round 2 or 3 | Later | Never |
| :--- | ---: | ---: | ---: | ---: |
| Is it good enough to send? | 11 | 2 | 1 | 1 |
| Which statements say too much? | 7 | 8 | 0 | 0 |

The first critic looks faster. But one of the reports that it let through says, "Customers often complain about late delivery", and no document says how often. We gave the 14 reports that it had accepted to the second critic, twice each. To three of them, it objected both times, and to two more only once.

That last number is a warning. The critic is a model too, and it doesn't always see the same thing.

### 2. Let code check first

What code can check, it checks every time, before you pay for a critic. A draft has at most 80 words, names only documents that the writer got, and has no digits that aren't in them.

Our first version looked for each number in all documents. Then a draft said, "9 had cracked shades (41% of returns) … [D3]", and it passed, because there is a 41 in D1. So now, each statement is compared with the document that it names (shortened):

```ts
for (const statement of statementsIn(draft)) {
  const known = wordsOf(documentsNamedIn(statement));
  for (const word of plain(statement))
    if (/^\d/.test(word) && !known.has(word))
      problems.push(`the number ${word} is not in ${names}`);
}
```

This check has limits. "About twenty-three percent" gets through, and so do two numbers that swapped places. Those are left for the critic.

### 3. Build the loop, and its end

Each step is a function. It gets the shared state, and returns only the fields that it changes (shortened):

```ts
const again = (state) =>
  state.problems.length > 0 && state.round < MAX_ROUNDS ? "write" : END;

new StateGraph(State)
  .addNode("write", …)
  .addNode("check", …)
  .addNode("criticize", …)
  .addEdge(START, "write")
  .addEdge("write", "check")
  .addConditionalEdges("check", (state) =>
    state.problems.length === 0 ? "criticize" : again(state))
  .addConditionalEdges("criticize", again)
  .compile();
```

`MAX_ROUNDS` is three, because all 15 runs with the better question were done by then. Time can end the loop too: a report has 60 seconds, and three slow rounds don't fit into that.

For three steps in a row, a plain `for` loop would do, and it would be shorter. We take [LangGraph.js](https://docs.langchain.com/oss/javascript/langgraph/overview) because of what comes next: steps that run at the same time in the next lab, and in module 8, a workflow that survives a crash and waits for a person. [Mastra](https://mastra.ai/docs/workflows/overview) has steps and loops too, and the question for the critic matters just as much there.

### 4. Send the best draft, not the last one

A new draft can be worse than the one before. So `best` has its own rule for a new value, called a reducer:

```ts
best: new ReducedValue(…, { reducer: better })
// better(old, now) keeps the draft with fewer objections
```

And what if the provider goes down in round 3? `invoke()` throws, and two good rounds are gone. So we read the state after every step:

```ts
for await (const state of await graph.stream(input, { streamMode: "values" }))
  best = state.best;
```

If something fails now, we still have the best draft so far. When the critic still objects to it, the answer contains the objections, and the page can show them. And if no draft got as far as the critic, Mia gets the brief. Its quotes are real, but no critic has read it, so it can still say too much. The answer has `isBrief: true`, so that the page can say so.

For her question about November, the report now begins:

> Late parcels drew 41 of 180 customer messages in November, mostly from floor lamp buyers [D1].

It took two rounds. The record says `"rounds":["critic: 1","ok"]`. Watch these over time: when more and more reports need three rounds, something has changed.

---

## Common Pitfalls

- **Trusting the framework's limit.** LangGraph.js stops [after 25 steps](https://docs.langchain.com/oss/javascript/langgraph/graph-api#recursion-limit) by default, with an error. In our loop, that is in round 9, and with `invoke()` you'd have paid for nine drafts and got none.
- **Expecting percentages.** Our check also rejects a number that is correct but calculated. If managers want "23%", let code calculate it, and give it to the writer as a fact.
- **Forgetting the retries.** Each step can ask a model twice. Three rounds with two steps are up to twelve calls, after those for the brief.
- **Sending your state away.** With `LANGSMITH_TRACING=true` and a key, LangGraph sends each step to [LangSmith](https://docs.langchain.com/langsmith/observability-quickstart). That helps you find mistakes, but your documents go with it. Decide that on purpose.

---

## Key Takeaway

> **Ask the critic for one thing that the writer can fix, and let code decide when the loop ends.**
