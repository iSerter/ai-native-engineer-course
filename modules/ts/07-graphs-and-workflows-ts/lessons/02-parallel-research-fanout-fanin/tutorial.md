# Lab: Parallel Fan-Out/Fan-In with Typed Shared State

> **Track:** TypeScript Full-Stack · **Target Video Length:** 4 min · **Kind:** Lab

## Why This Matters

Mia asks for a bigger report: "Write a review of November: late parcels, returned lamps, and what customers wish for." That's three topics, so Atlas looks up three parts. One of the three calls fails, as calls do. The report still comes, it reads well, and it ends like this:

> The documents say nothing about returned lamps.

In November, 22 lamps came back. It's in a document that Mia may read. A manager who reads this report now believes that there was no problem.

We ran this 10 times with Claude Haiku 5.5, and all 10 reports said so in some form. [The critic from the last lab](../01-generate-critique-refine-graph/tutorial.md) didn't object once. How could it? The writer and the critic got the same documents, and for these documents, the sentence is true. Only our code knew that a call had failed, and it kept quiet.

---

## Mental Model

![A planner splits the request into three parts. All three are looked up at the same time, and one of them fails. Code gathers the results: found parts go to the writer, and code adds a line for the missing one.](./figures/parts.svg)

- **Fan-out:** one step starts several others at the same time.
- **Fan-in:** the next step waits for all of them.
- **Typed state:** every part has its own field, and it ends in one of three ways.

```ts
type Finding =
  | { status: "found"; text: string; documents: Document[]; … }
  | { status: "nothing found" }
  | { status: "failed" };
```

"Nothing found" means that we read all search results, and there was nothing in them. "Failed" means that we don't know. In a list of texts, both would just be missing.

---

## Worked Example

Get the [lab folder](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/07-graphs-and-workflows-ts/lessons/02-parallel-research-fanout-fanin/lab).

```bash
cd starter && npm install
npm test            # 10 of 230 fail
npm run gaps        # plays back the 20 real runs
```

### 1. Look up all parts at once

A small model makes the plan, and returns one to three questions. `Send` starts the step `research` once for each of them (shortened):

```ts
.addNode("research", async ({ part }) =>
  ({ findings: { [part]: await research(part) } }), { input: Part })
.addConditionalEdges("plan", (state) =>
  state.parts.map((part) => new Send("research", { part })))
.addEdge("research", "gather")   // waits for all of them
```

Now three steps write to `findings` at the same time. LangGraph doesn't guess what you want. Without a rule, it stops with an `InvalidUpdateError`. So the field gets a reducer:

```ts
findings: new ReducedValue(…, {
  reducer: (old, now) => ({ ...old, ...now }),
})
```

Each part writes under its own name. So it doesn't matter who is first.

We let the model take one second for each part. The three parts took 3 seconds before, and now they take 1. The planner, the writer and the critic answer from saved replies here. With real models, their time comes on top, and it doesn't get shorter.

### 2. Every part ends, and in time

When one step throws, LangGraph ends the whole run, and the other two answers are lost. When one hangs, `gather` waits. So a part always returns something (shortened):

```ts
const own = envelope.branch(PART_MS);     // its own deadline, 10 seconds
let finding: Finding = { status: "failed" };
try {
  // the report already counts for the daily limit, so its parts don't
  const uncounted = { ...deps, limit: COUNTED };
  const brief = await own.wait(createBrief(uncounted, own, person, part));
  if (brief.status === "done") finding = { status: "found", … };
  else if (brief.status === "nothing found")
    finding = { status: "nothing found" };
} catch {
  // it stays "failed"
}
own.end(finding.status);
return finding;
```

It begins as "failed", and only a good answer changes that. If we forget a case, the reader hears "we don't know", and not "there is nothing". A part is also "failed" when a document was too long to read, because the answer could be in there.

`branch()` also gives each part its own clock. Before, a request had one stage at a time, and with three parts at once, the times in our record would be nonsense. Now it says `"parts":[{"outcome":"failed","ms":15}, …]`.

### 3. Let code say what is missing

You could tell the writer that a part has failed, and hope that it passes this on. We don't need hope here, because code knows it for certain. So the writer never sees Mia's request. It gets only the questions that have an answer:

```ts
const found = foundIn(state);
return {
  question: found.map((one) => one.part).join(" "),
  documents,
};
```

And code writes the rest under the report:

```text
We could not look this up: What returned lamps were there in November?
```

| The part about returned lamps failed | Reports with a sentence about returns |
| :--- | ---: |
| The writer gets the whole request | 10 of 10, all wrong |
| The writer gets only the found parts | 0 of 10 |

You can [read all 20 runs](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/07-graphs-and-workflows-ts/lessons/02-parallel-research-fanout-fanin/lab/solution/replies/gaps.json). The line is part of the text itself, so it's still there when somebody copies the report into a mail.

If no part was found, there is no report. And if all three failed, it doesn't count for Mia's daily limit.

---

## Common Pitfalls

- **Adding to a list.** A reducer that appends works, until a loop comes back to the same step. Then the same finding is there twice. Under a name, the second one replaces the first.
- **Thinking that it's cheaper.** Three parts take less time, but not less money. By our estimate, their prompts have 4,000 tokens together, and one brief has 1,400. The plan is a call too.
- **Forgetting the others.** One report asks three models at once, and ten reports ask thirty. Your provider's [limit](../../../../core/07-stateful-agent-orchestration/lessons/02-bounded-cycles-and-fanout-fanin/tutorial.md) counts all of them.
- **Trusting the plan.** The planner is a model, and it can leave out a topic. Then nobody looks it up, and code doesn't know that it's missing. The answer contains the list of parts, so show it to Mia. If the planner fails, the report says that a topic may be missing.

---

## Key Takeaway

> **Let every parallel part end as found, nothing found or failed, and let code tell the reader which one it was.**
