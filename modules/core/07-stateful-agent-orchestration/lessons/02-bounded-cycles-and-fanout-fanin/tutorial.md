# Fan-Out/Fan-In Parallelism & Bounded Cycles

> **Track:** Core Architecture · **Target Video Length:** 4 min · **Kind:** Concept

## Why This Matters

The report from [the last lesson](../01-choosing-the-right-abstraction/tutorial.md) reads 80 messages, one after another. At 600 ms each, that takes 48 seconds.

The messages don't depend on each other, so a developer starts all 80 calls at the same moment. Now it takes 0.6 seconds, and the report says:

> Damaged lamps went from 1 in November to 4 in December.

With all the replies, it's 4 and 14. The provider refused 64 of the 80 calls because they came too fast. The code skipped the calls that failed, and counted the 16 that were left. Nobody saw an error.

---

## Mental Model

Two shapes make a workflow more than a straight line:

- **Fan-out and fan-in:** many calls run at the same time, and one step waits for all of them.
- **A cycle:** a step can send the work back to an earlier step.

![Code gets the returns, ten readers work at the same time, and code counts when all are done. If too many are missing, it stops. Then the model writes, and code checks. A bad draft goes back to the writer, up to three rounds in all. After that, the report is sent without a text.](./figures/graph.svg)

Both raise the same question: **when is this finished?** For a straight line, that's easy. Here, your code has to say it.

---

## Worked Example

### 1. Limit how many run at once

Start ten workers. Each takes the next message from one shared list, until the list is empty:

```text
function read_all(rows):
  run 10 workers at the same time, each doing:
    while there is a next row:
      found[row.id] = read_safely(row)       # a reason, or none
  wait until all workers are done
  return found
```

Why ten? One worker makes a call every 600 ms. Ten workers make about 17 calls a second, or 1,000 a minute. That is the [standard limit](https://platform.claude.com/docs/en/api/rate-limits) for Claude Sonnet 5 on the Start tier. The same page says that a limit per minute can be enforced per second. That's why 80 calls at once can fail, even though 80 is far below 1,000.

So ten is the most that fits. If answers come faster than 600 ms, ten workers make more calls, and some are refused. Start with fewer, or also limit the calls per second. New accounts can have lower limits, so look up your own.

If other parts of your service use the same account, leave room for them.

### 2. Give every call an end

A call can also hang. So `read_safely` gives up on time, and never throws:

```text
function read_safely(row):
  try at most 2 times, 1 second each:
    return read_message(row.message)
    if the provider says 429 and a try is left:
      wait as long as it asks, but not past the deadline
  return none
```

The deadline is for the whole step. Ours is 15 seconds.

### 3. Look at what is missing before you count

When all workers are done, some rows may have no reason. Decide in advance how many you accept:

```text
missing = rows where found is none
if missing is more than 5% of rows:
  stop, and tell a person
report "77 of 80 messages were read", and count
```

We ran all of this against a stand-in provider that answers in 600 ms and allows 1,000 calls a minute:

| | Time | Read | Damaged, Nov → Dec |
| :--- | ---: | ---: | :--- |
| One after another | 48.1 s | 77 of 80 | 4 → 14 |
| All at once, failures skipped | 0.6 s | 16 of 80 | **1 → 4** |
| Ten workers | 4.8 s | 77 of 80 | 4 → 14 |
| Ten workers, six calls hang | 6.4 s | 71 of 80 | Stopped, no report |

The three missing messages are replies that didn't pass our checks in module 2. The last row has no numbers, and that's right. No report is better than a wrong one.

### 4. Let the check say what is wrong

Now the model writes two sentences for the manager. The first draft says:

> Returns went up because more lamps arrived damaged: 15 in December, after 4 in November. Most of them came from one warehouse.

Code can check that. Every number must be one that we counted, and the important ones must be there:

```text
15 is not one of our numbers
say damaged_december: 14
say damaged_december_rtm2: 11
name the warehouse, RTM-2
```

Send this list back with the draft, and the writer has something to fix. The second draft passes:

> Returns went up because more lamps arrived damaged: 14 in December, after 4 in November. 11 of the 14 were packed in warehouse RTM-2.

This check has a limit: it finds wrong numbers, not numbers in the wrong place. "4 in December, after 14 in November" would pass. So always send the table with the text, and let the reader compare.

### 5. Stop the loop

What if the third draft is still wrong? Or the tenth?

```text
for round in 1 to 3:
  draft = write(facts, draft, wrong)
  wrong = check(draft)
  if wrong is empty: return draft
return none                      # send the table without a text
```

A loop needs two ends: a check that can pass, and a limit for when it doesn't. The limit also needs a plan. Ours is to send the table alone. It's less friendly, and it's correct.

Our check is code. Many people use a second model instead, and ask it, "Can this be better?" It nearly always can, so only the limit stops the loop.

What if there is no limit? Say that every prompt also contains all earlier drafts and remarks. At $2 and $10 per million tokens, it costs this much:

| Rounds | Longest prompt, in tokens | Cost | Time, at least |
| ---: | ---: | ---: | ---: |
| 3 | 234 | 0.4 cents | 4 seconds |
| 100 | 6,636 | $1.41 | 2 minutes |
| 1,000 | 66,036 | $133 | 20 minutes |

Frameworks have their own limit, and it may not be the one you expect. LangGraph stops a run after [25 steps in JavaScript](https://docs.langchain.com/oss/javascript/langgraph/graph-api#recursion-limit), and after [10,007 steps in Python](https://docs.langchain.com/oss/python/langgraph/graph-api#recursion-limit). With two steps a round, that is 12 rounds or 5,003. Set your own.

[Run it yourself](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/core/07-stateful-agent-orchestration/lessons/02-bounded-cycles-and-fanout-fanin/data). We wrote the two drafts ourselves. The last table is a calculation without a prompt cache, and we counted the tokens with a public tokenizer from OpenAI.

---

## Common Pitfalls

- **Matching answers by the order they arrive.** With ten workers, message 7 can finish before message 3. Save each answer under its id.
- **Two retries on top of each other.** Many provider libraries already retry, [often twice](https://developers.openai.com/api/docs/guides/rate-limits). If your code retries too, one bad call becomes six. Turn one of them off.
- **Asking a critic "Is this good?"** Give it a list of rules it can answer with yes or no. Check in code whatever code can check.
- **Hurrying when nobody waits.** For a report that runs at night, a [batch service](https://platform.claude.com/docs/en/build-with-claude/batch-processing) costs half as much. Most batches finish within an hour.

---

## Key Takeaway

> **Run independent calls at the same time, and give every wait and every loop an end that your code controls.**
