# Lab: Idempotency Keys, Dry-Run Mode & Recoverable Errors

> **Track:** TypeScript Full-Stack · **Target Video Length:** 4 min · **Kind:** Lab

## Why This Matters

In [the last lab](../01-typed-tool-registry-with-zod/tutorial.md), a model drafted tasks for Mia. Now Mia gets a "Create" button. It sends the draft to the tracker, the service where the team keeps its tasks.

Mia presses it and waits. Nothing happens, so Mia stops and presses it again. Here is what the tracker saw:

```text
created AT-3 "Find why lamp shades crack …", but the answer got lost
created AT-4 "Find why lamp shades crack …"
```

**Two tasks from one decision.** And nobody did anything wrong. From our side, "the task was never created" and "it was created, but we didn't hear about it" look exactly the same.

A second task is only annoying. A second refund or a second email to all customers is not.

---

## Mental Model

You can't prevent the second try. So sort the work into three steps, and make each one safe to repeat:

![The model prepares a draft with the ID 7f3a. Mia presses Create twice. Both requests go to the tracker with the same key, task:7f3a, and the tracker creates one task, AT-3.](./figures/one-draft-one-task.svg)

| Step | Who | If it happens twice |
| :--- | :--- | :--- |
| Prepare | The model | There is one more draft. Nothing was created. |
| Say yes | A person | It's the same draft. |
| Create | Our code | It's the same key, so there is one task. |

The first step is a **dry run**: it does everything except the action. The key in the last step is an [idempotency key](../../../../core/04-tool-calling-execution/lessons/02-parallel-tools-and-idempotency/tutorial.md). The tracker creates one task for each key, however often we ask.

---

## Worked Example

Get the [lab folder](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/04-safe-tool-registry-ts/lessons/02-idempotency-dry-runs-and-recovery/lab).

```bash
cd starter && npm install
npm test        # 14 of 132 fail
```

### 1. Take the key from the draft

What should the key be? The title looks like a good choice, until you see what a model does with it. In the last lab's recordings, 19 of 20 runs drafted the task about late lamps. **They gave it 15 different titles.** You can't recognize a task by the model's words.

A draft has something better: an ID that our own code gave it. This is `src/confirm.ts`, shortened:

```ts
const draft = deps.drafts.find(person, id);   // only their own
if (!draft) return notFound;
if (draft.created) return created(draft.created);
if (!draft.asked) {
  if (!stillTrue(draft)) return changed;      // it may be old
  draft.asked = Date.now();
} else if (olderThanADay(draft.asked)) return pleaseLook;

const task = { team: person.team, title: draft.title, … };
draft.created = await tracker.create(task, `task:${draft.id}`, …);
```

Every click on this draft has the same key. The check for changes runs only **before we ask for the first time**. After that, the task may exist, and sending Mia to a new draft could make a second one.

If the model drafts the same thing again, that is a new draft, and the person can see it and say no.

`confirmDraft` is not in the registry. **The model has no tool that creates anything.**

### 2. Ask again, with the same key

With the key in place, our code can simply try again. `src/tracker.ts` gives each try two seconds:

| What happened | What we do |
| :--- | :--- |
| No answer, or one we can't read | Try once more, with the same key |
| `409`, `429` or `5xx` | Try once more, with the same key |
| Any other error code | Stop. The mistake is ours. |
| Still nothing after two tries | Say that we don't know |

The last row needs careful words. "It failed" would be a guess, and it could be wrong:

```text
We don't know yet if the task was created. Press Create again.
You won't get it twice.
```

### 3. Tell the model what to do next

The model also gets a new tool, `list_tasks`, so that it doesn't draft what the team already has. It asks the tracker too, so it can fail too. What should the model read then? We tried two texts in Claude Code, 12 runs each with Claude Haiku 5.5. The first is what a tool without our registry would send:

| What the model reads | Runs that called it again | Calls in all |
| :--- | ---: | ---: |
| `Error: connect ETIMEDOUT 10.0.3.7:443` | 12 of 12 | 38 |
| The text below | **0 of 12** | 12 |

```text
The list of tasks is not available right now. Do not call
list_tasks again. Draft the tasks anyway: the person sees them
before anything is created.
```

Our code has already tried twice, so another call would only cost time. The second text tells the model not to try, and what to do instead.

### 4. Lose an answer

In your finished starter, or in `solution/`:

```bash
LOSE_ANSWERS=1 npm start
# in a second terminal: get drafts, then press Create twice
curl -s http://127.0.0.1:4000/tasks \
-H "authorization: Bearer demo-mia" \
-d '{"request":"Read our documents and draft every task that is worth doing."}'

curl -s -X POST http://127.0.0.1:4000/drafts/THE-ID/confirm \
-H "authorization: Bearer demo-mia"
```

The first click takes two seconds, because the first try waits for an answer that never comes. Then both clicks say the same:

```json
{ "status": "created", "task": "AT-3" }
```

You can [read all the runs](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/04-safe-tool-registry-ts/lessons/02-idempotency-dry-runs-and-recovery/data).

---

## Common Pitfalls

- **A new key for each try.** A random key made just before the request looks right, and it protects nothing. That is the bug in the starter.
- **Trusting the key for ever.** Services forget keys. [Stripe's API v1 removes them](https://docs.stripe.com/api/idempotent_requests) after a day or more. So `confirmDraft` saves the task's ID. If it still has none after 24 hours, it stops asking, and Mia has to look in the tracker.
- **Counting on a better answer.** Stripe's API v1 also saves a `500`, and returns the same one for the same key. With such a service, look the task up instead.
- **Changing a draft under the same key.** Our tracker refuses an old key with new content, and so does Stripe. If Mia can edit a title, save it as a new draft before anything is sent.

---

## Key Takeaway

> **The model prepares, a person says yes, and one key makes it happen once.**
