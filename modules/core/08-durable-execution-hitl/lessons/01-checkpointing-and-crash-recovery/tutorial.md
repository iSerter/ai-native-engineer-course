# Checkpointing State for Crash Recovery

> **Track:** Core Architecture · **Target Video Length:** 4 min · **Kind:** Concept

## Why This Matters

The shop knows now [why returns went up](../../../07-stateful-agent-orchestration/lessons/01-choosing-the-right-abstraction/tutorial.md): warehouse RTM-2 packed some lamps without enough foam. Ten customers have a lamp from that batch and haven't written yet. So we write first. For each one, a model writes a letter that fits their order, and our code sends it.

Just after the seventh letter goes out, the server restarts. A deployment, a power cut, too little memory: it happens. The job starts again, from the beginning.

Seven customers get two letters. And because a model wrote them, the two letters aren't even the same.

---

## Mental Model

A crash can come between any two steps. So ask one question after each step: **if the job dies now, what does the next start know?**

![The job at customer 7. Write, save the mail, send it with a key, save that it was sent. The crash comes after sending and before saving, so the next start doesn't know that the mail is out.](./figures/where-it-dies.svg)

Saving where you are is called a **checkpoint**. After a restart, the job reads the checkpoints and continues from there.

But there is one gap that no checkpoint can close. The mail service and your database are two systems. If the job dies after the mail is sent and before that is saved, the next start thinks it still has to send it.

---

## Worked Example

### 1. Save each customer when they are done

```text
for customer in customers:
  if customer is saved as done: skip
  letter = write_letter(customer)         # model
  send_mail(customer, letter)
  save customer as done
```

This is much better. After a restart, the first six are skipped. But customer 7 still gets two letters, if the job died in the gap.

### 2. Send a key with the mail

We know this from [module 4](../../../04-tool-calling-execution/lessons/02-parallel-tools-and-idempotency/tutorial.md): give the action a name, and send it along. A service that has seen the key doesn't do the work again. Mail services can do this too, for example [Resend](https://resend.com/docs/dashboard/emails/idempotency-keys).

```text
send_mail(customer, letter, key = "recall-rtm2/" + order_id)
```

We killed the job at customer 7 and started it again, with a stand-in that follows Resend's rules for keys. It stopped with an error:

```text
409 invalid_idempotent_request
```

The key was the same, but the letter wasn't. After the restart, the model wrote a new one. The service can't know which letter we mean, so it refuses. It keeps refusing until it forgets the key, and then customer 7 gets a second letter.

### 3. Save the mail before you send it

A model's reply is a result like any other. Save it as soon as you have it. Save the whole mail, with the address, the subject and the text, because a new version of our code could change those too:

```text
for customer in customers:
  row = saved row for this order
  if row is sent: skip
  if there is no row:
    mail = write_mail(customer)           # model
    row = save(order_id, mail, saved_at = now, sent = false)
  if row.saved_at is more than 24 hours ago:
    ask a person, and skip
  send(row.mail, key = "recall-rtm2/" + order_id)
  save sent = true for this order
```

Now the second start sends exactly the same mail with the same key. If the first one went out, nothing happens. If it didn't, it goes out now. The job also doesn't pay twice for a letter it already has.

**Keys don't live for ever.** Resend remembers them for 24 hours. If the job dies on Friday and starts again on Monday, the key can't protect us any more. That's why the job saves the time. After a day, a person looks up whether the mail went out.

And if the job starts again very quickly, its first request may still be running. Then the service answers with another 409, `concurrent_idempotent_requests`. Wait a moment, and send the same again.

### 4. Kill it everywhere

Don't trust a design like this because it looks right. We started a real process, killed it with `SIGKILL`, and started it again. We did this after each step, and while a mail was being sent, for every customer:

| What the job saves | Everyone got exactly one mail |
| :--- | ---: |
| Nothing | 2 of 40 runs |
| Each finished customer | 20 of 40 runs |
| Each finished customer, and the mail has a key | 20 of 40 runs, the others are stuck |
| Each step, and the mail has a key | **50 of 50 runs** |

The last design has one more step, so it has ten more moments to die in. [Run it yourself](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/core/08-durable-execution-hitl/lessons/01-checkpointing-and-crash-recovery/data). The model and the mail service in it are small stand-ins, and it takes less than a minute.

### 5. Use a framework for the saving

If you have many jobs like this, let a tool do the saving. Temporal, LangGraph and others save each step and continue after a crash. Check when they save. LangGraph has [three modes](https://docs.langchain.com/oss/python/langgraph/checkpointers#durability-modes), and only `sync` saves each step before the next one starts.

They can't close the gap for you. Temporal's documentation describes the same crash, right after the work and just before it is reported, and [recommends that every such step is safe to repeat](https://docs.temporal.io/activity-definition#idempotency). The key is still your job.

---

## Common Pitfalls

- **A key that changes with each start.** A random key made at each start never matches, and neither does one with the time in it. Build it from the job's name and the order.
- **One bad address that stops everyone.** If the mail service refuses customer 4, every start stops there, and customers 5 to 10 never get a letter. Mark that customer as failed, tell a person, and go on.
- **One big step.** If "write and send all ten" is one step, there is nothing to continue from. Make each action outside your system its own step.
- **Testing only the normal way.** Kill the job in a test, right after each action. It's the only way to see the gap.

---

## Key Takeaway

> **Save the result of each step before the next one starts, and give every outside action a key, so that doing it again changes nothing.**
