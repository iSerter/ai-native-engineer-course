# Lab: Approval Interrupts & Async Worker Queue

> **Track:** TypeScript Full-Stack · **Target Video Length:** 4.5 min · **Kind:** Lab

## Why This Matters

Mia writes to Atlas at five in the afternoon: a review of November, please, and send it to Omar.

Our app has two problems with that. Mia has to keep the page open until the report is finished. And if Atlas simply sends it, Omar gets a text that no person has read.

So Mia should read it first. But Mia has gone home, and the answer comes in 16 hours. What does our program do until then?

---

## Mental Model

![A report is queued, running, waiting, queued, running and finished. Mia orders it, worker 1 writes it and asks, Mia says yes, and worker 2 sends it. While it is waiting, nothing runs.](./figures/one-report.svg)

It does nothing. Every report has a **status** in the database, and only two of them need a program:

- **queued**: some worker should take this.
- **running**: a worker has it.
- **waiting**: a person has to answer. No worker has it, and it uses no memory.
- **finished**.

Mia's answer puts the report back into the queue. Any worker can go on, because [the steps are saved](../01-postgres-checkpointing-and-resume/tutorial.md).

---

## Worked Example

Get the [lab folder](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/08-checkpoints-queues-hitl-ts/lessons/02-approval-interrupts-and-job-queue/lab).

```bash
cd starter && npm install
npm test            # 32 of 279 fail
npm run nights      # nine ways in which it can go wrong
```

### 1. One worker for each report

`POST /reports` only adds a row and answers `202` with a number. The workers look for rows. This is how one of them takes a report:

```sql
UPDATE reports
SET status = 'running', lease = $1, starts = starts + 1,
    lease_until = now() + interval '15 seconds'
WHERE id = (
  SELECT id FROM reports
  WHERE status = 'queued'
     OR (status = 'running' AND lease_until < now())
  ORDER BY starts, created
  LIMIT 1
  FOR UPDATE SKIP LOCKED)
RETURNING *
```

Finding a report and taking it is one statement. `SKIP LOCKED` means: if another worker is just taking this row, go to the next one and don't wait. [PostgreSQL's documentation](https://www.postgresql.org/docs/current/sql-select.html#SQL-FOR-UPDATE-SHARE) names queues as the use for it.

Does it matter? The starter first looks, and then takes. We let both versions hand out 200 reports on a real PostgreSQL 17 server, once each:

| Workers | Look, then take | One statement |
| ---: | ---: | ---: |
| 2 | 399 times | 200 times |
| 20 | 1,371 times | 200 times |

This only counts how often a report was handed out, without any model. But with just two workers, almost every report would have been written twice.

The **lease** is for workers that die. A living worker renews it every 5 seconds. After 15 seconds without that, another one may take the report. Whatever a worker saves about a report, it saves with `WHERE lease = mine`. LangGraph knows nothing about that, so we put the same check in front of its checkpointer. Now a worker that hung for a minute can't overwrite the work of the next one.

### 2. Stop and ask

In LangGraph, a step stops the workflow with [`interrupt()`](https://docs.langchain.com/oss/javascript/langgraph/interrupts) (shortened):

```ts
.addNode("ask", (state) => ({
  answer: interrupt({ to: state.recipient, report: resultOf(state) }),
}))
.addNode("send", async () => ({ mail: await send() }))
```

It looks as if the program waits in the middle of that line. It doesn't. The workflow ends, and we save the question and let go of the report:

```ts
if (isInterrupted(now)) question = now[INTERRUPT][0].value;
…
if (question) await reports.wait(id, lease, question);
```

When the answer comes, another run goes on:

```ts
const input = waits && row.answer
  ? new Command({ resume: row.answer }) : …;
```

LangGraph then runs the step `ask` **again from its beginning**, and this time `interrupt()` returns the answer. So nothing else may happen in that step. That's why sending has a step of its own.

### 3. One yes, for one text

The answer is one update, and all the rules are in its `WHERE` (shortened):

```sql
UPDATE reports SET status = 'queued', answer = $1
WHERE id = $2
  AND person = $3                     -- Mia's own report
  AND status = 'waiting'              -- only the first answer
  AND asks ->> 'id' = $4              -- to this question
  AND asked_at > now() - interval '48 hours'
```

Why does the question have an ID? Suppose we deploy new prompts while Mia is away. Atlas writes the report again, and asks again. But one of Mia's tabs still shows the old text. A yes from that tab isn't a yes to the new text, so it changes no row.

The model has no tool for any of this. It can't answer, and it never sees who the reader is. Mia picks Omar, and code checks that Omar is a colleague.

### 4. Look again, then send

After the yes, code checks three things (shortened):

```ts
for (const source of state.documents)
  if ((await library.find(mia, source.id))?.text !== source.text)
    return row.sendingSince ? "unknown" : "outdated";
const ms = await reports.sendingFor(id, lease);
if (ms > KEY_MS) return "unknown";        // 24 hours
await sendMail({ …, text: row.asks.report.text }, `report:${id}`);
return "sent";
```

1. **Are the documents still the same?** In 16 hours, somebody may have corrected a number. Then Mia's yes is too old. But if we have tried to send it before, Omar may have it already, and we say so.
2. **Is it the same text?** We send the text that was saved with the question. No model writes it again.
3. **Did we try before?** The worker can die after the mail is out, and before that is saved. The next one sends it again with the same key, and the mail service knows that it has it already. It may forget the key after a day, though. So if our workers were away for that long, we don't try again. We say that we don't know, and Mia asks Omar.

### Play the bad nights

`npm run nights` plays them with your code. The solution prints:

| What happens | Mails | What Mia reads |
| :--- | ---: | :--- |
| Mia hasn't answered yet | 0 | waiting |
| Mia says yes the next morning | 1 | sent |
| Mia says no | 0 | refused |
| Mia says yes in one window, and no in another | 1 | sent |
| Omar says yes | 0 | waiting |
| The worker dies right after sending | 1 | sent |
| A document changes before Mia says yes | 0 | outdated |
| We deploy, and then Mia says yes | 0 | waiting |
| Nobody answers for 48 hours | 0 | expired |

We also tried it with a new key for every try. Then the row with the dead worker says 2 mails.

---

## Common Pitfalls

- **Work before the question.** Everything in a step before `interrupt()` runs again after the answer. A mail or a new row in there happens twice.
- **Waiting in the worker.** If a worker holds the report until Mia answers, two open questions block both of our workers. Let go of the report first.
- **Trusting tests with one connection.** The database in this lab runs inside our process and does one statement after the other. There, no worker ever meets a locked row, so nothing changes if you leave out `SKIP LOCKED`. Test a queue once against a real server with many connections.
- **Losing the report with the mail.** If the mail service is down, the report itself is still good. Atlas tries three times in about half a minute. Then it shows the report to Mia, and says that it doesn't know about the mail.

---

## Key Takeaway

> **Save the question, let the worker go, and accept one answer to exactly the text that the person has read.**
