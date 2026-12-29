# Latency, Token & Reliability Budgets

> **Track:** Core Architecture · **Target Video Length:** 3 min · **Kind:** Concept

## Why This Matters

Order #1043 should have been the easy one. The lamp arrived six days ago with a cracked shade, and the service from [the first lesson](../01-probabilistic-vs-deterministic/tutorial.md) is built to refund it. Since then someone has added a retry, and an `explanation` field for later. In testing a refund took about 1.8 seconds, and the page waits 2.5 seconds before it gives up.

Then one connection to the model dropped just before the reply was complete. The service did the sensible thing and asked again. The second reply was fine, and the refund was paid three seconds after the click. By then the page had already said "Something went wrong", and the customer had pressed the button again. ([The next lesson](../03-anatomy-of-an-ai-request/tutorial.md) makes sure that second press doesn't pay twice.)

No prompt could have fixed that. Nobody had added up what a second try costs.

*The timings in this lesson are illustrative. Measure your own, then do the same sums.*

---

## Mental Model

Every model call spends from three budgets at once:

- **Reliability.** Each call can be wrong. When calls run one after another and all of them must be right, the chances multiply.
- **Time.** You wait for the first token, then for every token after it.
- **Tokens.** You pay for what you send and for what comes back, on every attempt.

Say each call gives the right answer 95% of the time, and calls fail independently of each other. Now compare one call with a chain of five:

| | One call | Five calls in a row |
| :--- | :---: | :---: |
| Right from start to finish | 95% | 0.95⁵ = 77% |
| Model time, at 600 ms a call | 0.6 s | 3 s |
| Prompts and replies you pay for | 1 | 5 |

![A hundred tickets go through five model calls, each right 95% of the time. 95, 90, 86, 81 and finally 77 tickets are still right.](./figures/five-calls.svg)

Five good steps make a poor chain. The chain is also late before your own code has run at all. So the first way to stay in budget is to make fewer calls: every rule you move into code, as in the first lesson, is a call you don't make.

**A retry moves budget around.** It spends time and tokens to buy reliability. If one call in 20 fails, a second attempt brings that down to about one in 400. Two things have to be true for that:

- **Your code can see the failure**, such as a timeout or a quote that isn't in the message. When the model picks the wrong reason and everything looks valid, nothing triggers a retry.
- **The second try has a fresh chance.** A dropped connection is bad luck. A reply that hit your token limit will probably hit it again.

---

## Worked Example

The refund service makes one model call. The page gives up 2,500 ms after the click, so that is the deadline. Here is whether a retry fits.

### 1. Add up one try, then two

| Step | Time |
| :--- | ---: |
| Travel to the service and back | 200 ms |
| Check the caller and load the order | 25 ms |
| Wait for the model's first token | 350 ms |
| Write the reply, 80 tokens at 80 a second | 1,000 ms |
| Check the reply | 2 ms |
| Pay the refund and save the record | 180 ms |
| **One try** | **1,757 ms** |
| A second model call and check | 1,352 ms |
| **Two tries** | **3,109 ms** |

One try leaves almost three quarters of a second to spare, which is why testing looked fine. Two tries miss the deadline by 609 ms.

### 2. Cut what nobody reads

Most of that time is the model writing. This is what it was writing:

```text
{
  "reason": "damaged",
  "evidence": "the shade came cracked",
  "explanation": "The customer reports that the shade of the
    desk lamp was cracked when it arrived, and that support
    said it would be fine. This is damage in delivery, not a
    change of mind, and the customer is asking for a full
    refund."
}
```

The code reads `reason` and `evidence`. Nothing reads `explanation`. Without it the reply drops from about 80 tokens to about 20, and generating it takes 250 ms instead of 1,000. One try now takes 1,007 ms, and two tries take 1,609 ms.

![Three timelines against a 2,500 ms deadline. The long reply takes 1,757 ms with one try and 3,109 ms with two, past the deadline. The short reply takes 1,609 ms with two tries.](./figures/deadline.svg)

### 3. Work backwards from the deadline

Those are typical times, and a slow call can take far longer. So don't guess a timeout. Work it out from the deadline, and round down as you go:

```text
deadline                   2,500 ms
the trip there and back     -200 ms
our own code                -209 ms
left for the model         2,091 ms
split in two               1,045 ms
timeout                    1,000 ms

one attempt                1,000 ms
wait for the first token    -350 ms
left for writing             650 ms
at 80 tokens a second     52 tokens
output limit              50 tokens
```

Our own code is loading, paying and two checks. The old 80-token reply needs 1,350 ms. It could never have finished inside 1,000 ms, so with that reply there was no safe way to retry. The deadline, not taste, decides how long a reply may be.

Now check a slow day. The 20-token reply needs 250 ms of writing, so it still fits if the first token takes 750 ms instead of 350.

### 4. Write the limits down

Keep them next to the prompt, where a reviewer can see them:

```yaml
refund_reason:
  deadline_ms: 2500          # the page gives up here
  attempts: 2                # the first try and one retry
  attempt_timeout_ms: 1000
  max_input_tokens: 1000     # longer messages go to a person
  max_output_tokens: 50      # the reply needs about 20
  when_spent: send_to_person
```

Now you know the worst case before the first request. The model can take 2 × 1,000 ms, so the customer waits at most 2,409 ms if the network, loading and paying keep to their times. Give loading and paying their own timeouts as well. When both attempts are spent, the ticket goes to a person, and the page can say so in time.

One more setting belongs here. Many models think before they answer. That thinking is [billed as output](https://developers.openai.com/api/docs/guides/reasoning.md) and counts towards the limit, so with 50 tokens such a model may stop before it writes any answer. A small reading job like this one doesn't need it. Choose a model that lets you [turn thinking off](https://platform.claude.com/docs/en/build-with-claude/thinking/reference/configuration), because the newest ones often don't.

The token bill has a ceiling too: 2 × (1,000 + 50) = 2,100 tokens. At $2 per million input tokens and $10 per million output tokens, that is half a cent, or $500 for 100,000 tickets that all go as badly as possible. Those are the December 2026 prices of [Claude Sonnet 5](https://platform.claude.com/docs/en/about-claude/pricing) and [GPT-6 Sol](https://developers.openai.com/api/docs/pricing.md). Both let you turn thinking off.

---

## Common Pitfalls

- **Keeping the SDK's defaults.** The Python SDKs from [OpenAI](https://github.com/openai/openai-python/blob/main/src/openai/_constants.py) and [Anthropic](https://github.com/anthropics/anthropic-sdk-python/blob/main/src/anthropic/_constants.py) both wait up to 10 minutes and retry twice. If your code retries too, two attempts can become six calls. Set the SDK's retries to 0 and retry in one place. Then put your own time limit around the whole call, because the SDK's timeout can start again each time a little data arrives.
- **Planning for the average.** Half your requests are slower than the median. Use a slow request, such as your 95th percentile, when you check whether a retry fits.
- **Counting only the prompt.** On the newest models, output tokens cost five to six times as much as input tokens, and they take most of the time.

---

## Key Takeaway

> **Every model call spends reliability, time and tokens, so set the limits before you write the prompt.**
