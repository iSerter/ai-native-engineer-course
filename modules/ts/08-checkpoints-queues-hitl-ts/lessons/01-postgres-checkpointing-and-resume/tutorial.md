# Lab: Postgres Checkpointing & Mid-Run Crash Recovery

> **Track:** TypeScript Full-Stack · **Target Video Length:** 4.5 min · **Kind:** Lab

## Why This Matters

Mia asks for the review of November. Atlas makes a plan, looks up three parts, writes a draft and asks the critic. That's six model calls.

After the fifth reply, while the critic is reading, we deploy a new version. The process ends, and everything it knew is gone. Mia sees a connection error, asks again, and Atlas starts from zero.

We counted: 12 model calls for one report that needs 6. And if nobody asks again, there is no report at all, and no trace that there should have been one.

---

## Mental Model

![The first process saves the plan and two parts in PostgreSQL. Then it is killed. The second process reads them, looks up the third part, and writes the report.](./figures/two-lives.svg)

A process can die at any moment. So keep three things in the database, not in memory:

1. **The job.** Mia has asked for a report. Save this before the first model call.
2. **The steps.** What each finished step has found. LangGraph calls this a checkpoint.
3. **The result.** When it's there, nobody needs the steps any more.

The next process reads the list of jobs without a result, and goes on.

---

## Worked Example

Get the [lab folder](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/08-checkpoints-queues-hitl-ts/lessons/01-postgres-checkpointing-and-resume/lab).

```bash
cd starter && npm install
npm test            # 10 of 249 fail
npm run kill        # kills a process in the middle of a report
```

### 1. Save every step

LangGraph saves the state after each step if you give it a checkpointer. The one for PostgreSQL is in [its own package](https://docs.langchain.com/oss/javascript/langgraph/checkpointers):

```ts
const steps = new PostgresSaver(pool, undefined, { schema: "steps" });
await steps.setup();                       // makes its tables

graph.compile({ checkpointer: steps });
```

Every report gets its own `thread_id`. We use the ID of the report. To continue, ask what was saved (shortened):

```ts
const thread = { configurable: { thread_id: id } };
const saved = await graph.getState(thread);
let state = { …, ...saved.values };       // what the last process has found

const input = saved.tasks.length > 0 ? null : { request };
const done = saved.tasks.length === 0 && "request" in saved.values;
const options = { ...thread, durability: "sync", streamMode: "values" };
if (!done)
  for await (const now of await graph.stream(input, options)) state = now;
```

There are three cases, and it's easy to forget one:

| What was saved | What to do |
| :--- | :--- |
| A step isn't finished | Go on. For LangGraph, the input `null` means this. |
| Nothing | The process died very early. Begin with the request. |
| All steps, but no result | Ask no model. Only make the result. |

Don't use `saved.next` for this. LangGraph first saves what a step has found, and then that the step is finished. If the process dies in between, the step is missing in `next`, and it looks as if everything were done. We got this wrong at first, and only a test that dies at every single save showed it.

`durability: "sync"` waits until a step is saved before the next one begins. Without it, LangGraph saves in the background, and after a crash more steps can be missing. (At the end of 2026, [the docs](https://docs.langchain.com/oss/javascript/langgraph/checkpointers#durability-modes) still say that `"sync"` doesn't wait in JavaScript. Since version 1.4.8 it does, and a test in the lab checks it.)

The three parts run at the same time, and each one is saved when it's finished. If two of them are done, only the third is looked up again.

### 2. Somebody has to continue

A checkpoint doesn't start by itself. At every start, Atlas looks for reports without a result (shortened):

```ts
for (const row of left) {
  if (row.starts < MAX_STARTS) {
    await runReport(deps, envelope, person, row);
  } else {
    await deps.reports.finish(row.id, { status: "failed" });
    await deps.reports.steps.deleteThread(row.id);
  }
}
```

Why count the starts? Suppose a report needs so much memory that it kills the process. The next start continues it, and dies too. Without a limit, one report keeps the whole app down. After three starts, we give up and say so.

If Mia asks again before that, there will be two reports. So the page should first show a list of Mia's reports, with this one as "running".

### 3. The result first, then delete

```ts
await deps.reports.finish(id, result);
await steps.deleteThread(id);
```

If the process dies between these two lines, some old steps are left, and the next start deletes them. The other way round, it would lose the steps and the result.

And do delete them. The steps contain the text of every document that the report has used. That's a second copy of private data, in a table that nobody thinks about.

### Kill it

`npm run kill` starts a real process, kills it with `SIGKILL`, and starts it again. Without a crash, the report needs 6 model calls:

| Killed after | Without saved steps | With saved steps |
| :--- | ---: | ---: |
| 1 of 6 replies | 10 calls | 9 calls |
| 2 of 6 replies | 10 calls | 8 calls |
| 3 of 6 replies | 10 calls | 7 calls |
| 4 of 6 replies | 11 calls | 7 calls |
| 5 of 6 replies | 12 calls | 7 calls |

On the left, the report was lost, and Mia had to ask again. On the right, it was finished without Mia. The calls that were running when the process died are paid twice. That's why it's 9 in the first row: three parts were on their way.

---

## Common Pitfalls

- **Thinking that nothing happens twice.** The process can die after a step has done its work, and before that is saved. Then the step runs again. For a model call, this costs a little money. For a mail or a payment, it's a real problem. [Give those a key](../../../../core/08-durable-execution-hitl/lessons/01-checkpointing-and-crash-recovery/tutorial.md), so that doing them twice changes nothing.
- **Continuing with old steps after a deployment.** The new version can have other prompts or another state, and a deployment is just when reports get interrupted. We save the version with the report. If it's a different one, we delete the steps and begin again.
- **Two copies of the app.** If both look for unfinished reports, both continue the same one. In this lab there is only one process. The next lab solves this.

---

## Key Takeaway

> **Save the job before you start it and every step after it's done, and let the next process finish what the last one began.**
