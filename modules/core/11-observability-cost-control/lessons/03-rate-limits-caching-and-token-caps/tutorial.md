# 429 Backoff, Semantic Caching & Per-User Caps

> **Track:** Core Architecture · **Target Video Length:** 3 min · **Kind:** Concept

## Why This Matters

The support assistant was down for ten minutes. Now it is back, 400 messages are waiting, and the service sends them all at once.

The provider allows 4,000 requests a minute. That sounds like plenty, but it can be [enforced second by second](https://platform.claude.com/docs/en/api/rate-limits), so there is room for about 67 in each second. We simulated this moment with one short call for each message. 79 get through and 321 are refused with a `429` and the advice to wait one second.

So everyone waits one second, and comes back at the same moment. This time 67 get through. After four tries, 121 of the 400 customers have no answer, although six seconds would have been enough for all of them.

---

## Mental Model

Too much can reach you in three ways, and each needs its own answer:

| Too much of what? | What to do |
| :--- | :--- |
| Too many calls at the same moment | Spread them out |
| The same question again and again | Answer it once |
| One customer who uses far more than the others | Stop at a limit |

This is the first one, with 400 messages. Each bar shows the calls of a tenth of a second:

![Two charts of calls over time. When everyone waits one second, there are four tall towers of calls, mostly refused, and 121 customers get no answer. With a random part added, the calls spread out over nine seconds and everyone gets an answer.](./figures/burst.svg)

---

## Worked Example

### 1. Wait as long as you're told, plus a random part

```text
function send_patiently(request, deadline):
  for try in 1, 2, 3, 4:
    reply = send(request)                    # the SDK's own retries are off
    if reply isn't a temporary refusal: return reply     # see below
    pause = seconds the provider asks for, or 1 if it doesn't say
    pause = pause + random between 0 and 2^(try - 1) seconds
    if try is 4 or now + pause is past the deadline: return "try later"
    sleep(pause)
```

The random part is called **jitter**. We simulated the burst 20 times with each method:

| 400 messages at once | Refused calls | Customers without an answer | Last answer |
| :--- | ---: | ---: | ---: |
| Everyone waits 1 s | 883 | 121 | 3.2 s |
| 1 s, plus a random part | 524 | **0** | 9.1 s |
| A queue that sends 60 a second | **0** | **0** | 6.7 s |

The queue is the best of the three, because it doesn't create the burst at all. If you know that a pile is waiting, put it in [a queue](../../../08-durable-execution-hitl/lessons/03-async-queues-and-background-runs/tutorial.md) and let the workers set the pace. Keep the random wait for the bursts you can't see coming.

**Find the limit that you reach first.** The simulation knows only the limit for requests, but tokens have one too. The first calls of our assistant have about 1,000 input tokens. With 2 million tokens a minute, that's room for about 33 calls a second, not 67, so its queue must be slower. A sudden jump can also be refused below the limit. Start slowly, and speed up step by step.

**Some refusals don't go away.** A `429` can also mean that this month's money is used up, and then each new try fails too:

- Anthropic sends no `retry-after` header in this case, and the error code is [`enforced_spend_limit_reached`](https://platform.claude.com/docs/en/api/rate-limits).
- OpenAI may send [`x-should-retry: false`](https://developers.openai.com/api/docs/guides/rate-limits), but not always, so check the error code for a billing problem.

Stop at once, and tell a person. A limit that you set yourself can even come back as a `400`, so read the error itself and not only the number.

### 2. Cache only what is true for everyone

A **semantic cache** compares the meaning of a new question with earlier ones. If one is close enough, it returns the old answer and calls no model. That's cheap, and dangerous:

| Customer | Question |
| :--- | :--- |
| 11 | Where is my parcel? |
| 15 | Where is my parcel? |

The words are the same, so the cache finds a perfect match, and customer 15 reads about somebody else's parcel. No threshold helps here.

So decide what may go **into** the cache. "How long can I return a lamp?" has one answer for everyone. Anything that used a customer's data has not. Don't let the model sort them. Keep a list of general questions with answers that a person has checked, and cache only those. Then a bad match can give a wrong general answer, but never another customer's order.

Make the version of the prompt and of the shop's policy part of the key, so that old answers disappear when the rules change. And measure first if you need a cache at all: all twelve of our customers asked about their own orders, so it would have helped none of them.

### 3. Stop at a limit

[Hotel Noord's request](../02-debugging-multi-turn-agent-traces/tutorial.md) used 77,451 input tokens before anyone noticed. A limit would have noticed on its own:

```text
before each model call:
  size = tokens in this prompt
  if request.used + size > 20,000:             stop, hand over to a person
  if not reserve(customer, today, size):       stop, hand over to a person
  request.used = request.used + size
```

The size comes from the provider's token counter, or from an estimate that is rather too high.

We checked the first limit against all recorded runs of the assistant:

| 20,000 input tokens for one request | Runs stopped |
| :--- | ---: |
| Old tools, Hotel Noord | 5 of 5 |
| Old tools, all other customers | 0 of 11 |
| New tools, all customers | 0 of 17 |

It stopped the hotel after two calls instead of up to eight. The largest normal request used 7,994, so 20,000 leaves room.

The second limit is for the whole day. Two requests of one customer can run at the same time, so `reserve` checks and counts in one step:

```sql
UPDATE daily_usage SET tokens = tokens + :size
WHERE customer_id = :customer AND day = :today
  AND tokens + :size <= daily_limit;
```

Create the customer's row for the day first, with 0 tokens. If the update then changes no row, the limit is reached. After the call, add the output tokens, or give the reserved ones back if it was refused.

The customer shouldn't see an error. Tell them that a person will answer, and look at the trace: either the limit is too low for a good customer, or something is broken. [Run both experiments](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/core/11-observability-cost-control/lessons/03-rate-limits-caching-and-token-caps/data).

---

## Common Pitfalls

- **Retrying the retries.** Many SDKs already try again by themselves. OpenAI's guide has the sum: three tries of yours, with two retries by the SDK each, are nine requests. Do it in one place.
- **Sending everyone to the second provider.** It has a limit too, and the same 400 messages arrive there at once. Spread them there as well.
- **Only a limit for the month.** It protects your bank account, but one broken request can use it up on the first day, and then the assistant is down for everyone.

---

## Key Takeaway

> **Wait as long as you're told plus a random part, cache only what is true for everyone, and stop each request and each customer at a limit.**
