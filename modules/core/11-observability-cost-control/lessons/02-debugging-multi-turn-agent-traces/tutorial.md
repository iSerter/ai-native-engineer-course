# Debugging Multi-Turn Traces vs. Single-Span Latency

> **Track:** Core Architecture · **Target Video Length:** 3 min · **Kind:** Concept

## Why This Matters

[One query](../01-opentelemetry-genai-conventions/tutorial.md) showed us where the tokens went. Of twelve requests to the lamp shop's assistant, Hotel Noord's used 77,451 input tokens. The other eleven used 34,949 together.

The hotel had written this:

> Hello, this is Hotel Noord. The desk lamp for room 12 came with a cracked shade, please refund it. And where are the two clip lamps for the bar?

So you look for the slow step. The hotel's five model calls took 0.6, 2.7, 0.8, 1.8 and 2.7 seconds. Two of them are the slowest of the day, but only just: another customer had a call of 2.5 seconds. No call failed. The times don't tell you why this request used so many tokens.

You could try a faster model now. It would make every step a little quicker, and leave the real problem where it is.

---

## Mental Model

An agent works in turns, and the model remembers nothing between them. So each call sends **everything so far** again: the instructions, the message, and every tool result.

That's why one step can look fine while the request doesn't. Read the whole trace, and ask two questions:

1. **What was done twice?**
2. **What was carried along?**

![Input tokens of the hotel's five model calls. The first has 992. Then a tool returns the order list, and each of the next four calls carries its 18,000 tokens again.](./figures/carried-along.svg)

The list of orders was fetched once and paid for four times.

---

## Worked Example

### 1. What was done twice?

Look for the same tool with the same arguments in one trace:

```sql
SELECT trace_id, tool, arguments, COUNT(*) AS times
FROM spans
WHERE operation = 'execute_tool' AND arguments IS NOT NULL
GROUP BY trace_id, tool, arguments
HAVING COUNT(*) > 1;
```

Tool arguments aren't recorded by default, because they can hold personal data. Switch them on for tools where they are harmless. An order number is, but `prepare_refund` gets the customer's words, so it stays off and out of this query.

| Customer | Call | Times |
| :--- | :--- | ---: |
| 11 | `delivery_status` for order 1058 | 3 |
| 15 | `delivery_status` for order 1070 | 3 |
| 18 | `delivery_status` for order 1090 | 3 |
| 31, the hotel | `delivery_status` for order 2311 | 2 |

It isn't only the hotel. Everyone with a parcel on its way is in this list. Here is what the tool said, each time:

```json
{
  "status": "loading",
  "message": "Still asking the carrier. Call again in a moment."
}
```

The model did what the tool said. In four more runs of the hotel's message, it asked three to five times.

### 2. What was carried along?

Go through the calls and look for a jump in the input tokens. The hotel's first call had 992, the second 18,996. In between was one tool call, `list_orders`. The hotel has 240 orders, and the tool returned all of them, with every field.

Now the two mistakes multiply. Each needless question to the carrier also sends the 240 orders again.

### 3. Fix the tools, not the prompt

```text
list_orders(item)       returns the 5 newest orders, or the 5 newest with this
                        item, and says how many more there are

delivery_status(order)  if the carrier doesn't answer:
                        "The carrier isn't answering right now. Don't call
                        again. Tell the customer that it's on its way and
                        that they can look again later."
```

The second is a rule from [module 4](../../../04-tool-calling-execution/lessons/03-recoverable-errors-and-dry-runs/tutorial.md): an error message should tell the model what to do next. The first still needs a way to older orders, such as a search by order number. Our customers didn't need it.

Then we sent the same twelve messages again:

| | Before | After |
| :--- | ---: | ---: |
| Hotel Noord, input tokens | 77,451 | **7,731** |
| Hotel Noord, model calls | 5 | 5 |
| Customer 11, model calls | 4 | **2** |
| Customer 11, time | 5.0 s | **1.7 s** |
| All twelve, input tokens | 112,400 | **37,074** |
| Middle (median) time of a single call | 1.0 s | 0.9 s |

Look at the last row. If you watch only the median time of a call, almost nothing happened. And the hotel still needs five calls, because the model now searches twice, once for each lamp. More searches, but a tenth of the tokens.

We had put both mistakes there on purpose, but the numbers are measured, and they weren't luck. Over five runs, the hotel's old request used 77,451 to 135,668 input tokens. Over six runs, the new one used 7,689 to 7,994. [Check the numbers yourself](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/core/11-observability-cost-control/lessons/02-debugging-multi-turn-agent-traces/data). The script reads the runs from lesson 1.

---

## Common Pitfalls

- **Hoping that the cache will fix it.** Claude Haiku 5.5 [reads cached tokens at a tenth of the price](https://platform.claude.com/docs/en/about-claude/pricing). In our best case, nearly all of an old run's 96,778 input tokens came from the cache, because we had just sent the same message. That still costs more than the new request's 7,731 tokens at full price. The first run found nothing in the cache, and paid extra to fill it.
- **Looking at averages.** One expensive request disappears in an average over thousands. Sort by the total of each trace, and open the top ten.
- **Testing with small customers.** Eleven of our twelve had one or two orders, and for them the tool was fine. Put your biggest customer into the test set.

---

## Key Takeaway

> **When a request is slow or expensive, read the whole trace, and look for work that was done twice and for data that was carried along.**
