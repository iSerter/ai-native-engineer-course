# Decoupling Slow Agent Runs onto Async Queues

> **Track:** Core Architecture · **Target Video Length:** 3 min · **Kind:** Concept

## Why This Matters

Eva has a button now: "Write to the ten customers". It starts [the job from the first lesson](../01-checkpointing-and-crash-recovery/tutorial.md), inside the web request. Say a letter takes 3.5 seconds, so ten letters take 35.

After 30 seconds, Eva sees an error:

```text
504 Gateway Timeout
```

Between the browser and our code there is a gateway, and it doesn't wait for ever. [Heroku](https://devcenter.heroku.com/articles/request-timeout) stops after 30 seconds and calls it a 503. [HTTP APIs on AWS](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-quotas.html) wait 30 seconds at most, too.

But our code never heard about that. It goes on, and all ten letters are sent. Eva reads "failed" and clicks again. Now two copies of the job run at the same time, and the second one crashes into the first.

---

## Mental Model

Two things were tied together: answering Eva, and doing the work. Take them apart.

![The browser asks the web server for the letters. The web server adds job 1 to the jobs table and answers at once. A worker takes the job and saves each step. The web server reads from the table how far it is.](./figures/apart.svg)

The web request only writes down **what** should be done. That list of waiting work is the **queue**. A **worker** is a separate program that takes a job from it and does the work, however long it takes.

---

## Worked Example

### 1. Answer at once

```text
on "Write to the ten customers":
  job = add_job("recall-rtm2")     # the name is unique
  return 202 Accepted, job.id
```

`202` means: I have your request, and it isn't done yet. The name does the same as the key in the first lesson. If Eva clicks twice, the second click finds job 1 and gets the same number back.

### 2. Let one worker take it

```text
update jobs
  set status = "failed"
  where status = "running" and lease_until is in the past and attempts >= 3

update jobs
  set status = "running", worker = me,
      lease_until = now + 15 seconds, attempts = attempts + 1
  where id = the first job that is "waiting",
             or "running" with lease_until in the past
```

Finding the job and taking it must be one step, or two workers take the same one. In Postgres, add `FOR UPDATE SKIP LOCKED` to the part that finds the job.

A worker can die, and a dead worker can't tell anybody. So it only borrows the job. This is called a **lease**. While the worker lives, it renews the lease every 5 seconds. If it goes silent for 15, another worker may take the job.

A worker can also hang and keep renewing, for example when a model never answers. So **give every call a time limit**. Ours is 10 seconds. Then a hanging call becomes an error, the worker lets go, and the job is taken again.

The second worker doesn't start from zero. It runs the job from the first lesson, which saves each step and sends each mail with a key. **A queue without those two would send letters twice.**

### 3. Show how far it is

The page asks for job 1 every few seconds, and the answer comes from the saved steps:

```text
running, 6 of 10
```

Eva can close the browser, have lunch and look again. Nothing depends on that page.

### 4. Kill the worker

We ran both versions with real programs. The model, the mail service and the gateway are stand-ins, and our clock ran ten times faster. These are the times without the speed-up:

| What happens | Eva sees | Mails |
| :--- | :--- | ---: |
| The job runs inside the web request | "504" after 30 seconds | 10 |
| Eva clicks again | "500" after 3.5 seconds | 0 more |
| The job has a queue | "job 1" at once, and "done" within 41 seconds | 10 |
| The worker dies at customer 7 | "6 of 10" for a while, "done" within 51 | 10 |
| The model never answers for customer 3, once | "done" within 61 | 10 |
| Every worker dies at customer 7 | "failed" after about 90 | 7 |

Look at the last row. Something about customer 7 kills each worker. Without a limit, that job would come back for ever, and no other job would get its turn.

So count the attempts, and set the count back to 0 whenever a step is saved. Three restarts in a long job are normal. Three attempts without any progress are not. Then the job is `failed`, and a person looks at it.

### 5. Give a failed job a way back

Eva sees "failed, 6 of 10". In fact seven mails are out, because the worker died before it could save the seventh. Clicking again only finds the same failed job.

A person takes customer 7 out of the job, checks by hand whether that mail was sent, and starts the job again with 0 attempts. In our test, customers 8 to 10 then got their letters after 15 seconds.

If your code can see the problem itself, it doesn't have to stop at all. When the mail service refuses an address, mark that customer for a person and go on with the next one.

[Run it yourself](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/core/08-durable-execution-hitl/lessons/03-async-queues-and-background-runs/data). It needs no model.

### 6. You may not need to build this

One table is enough for many shops, but there are good queues already, such as [Amazon SQS](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html), where the lease is called a visibility timeout. SQS can deliver a job twice and doesn't know how far it is, so keep the keys and your own table.

For a single slow model call, some providers run it in the background for you. [OpenAI's background mode](https://developers.openai.com/api/docs/guides/background) gives you an id to ask for later.

---

## Common Pitfalls

- **Raising the timeout.** It helps until the next longer job. And a browser that closes still loses the answer.
- **A lease that isn't renewed.** If a step takes longer than the lease, a second worker starts on the same job while the first is still working. Renew it while you work, and stop when it's no longer yours.
- **"Running" for ever.** Show progress, not only a status. "6 of 10" that doesn't move for ten minutes tells you that something is wrong.
- **A quick question in the queue.** If the answer takes two seconds, a queue only makes it slower. Use one when the work can outlive the request.

---

## Key Takeaway

> **Answer at once with a job number, let a worker do the work, and save how far it is, so that anyone can ask and any worker can continue.**
