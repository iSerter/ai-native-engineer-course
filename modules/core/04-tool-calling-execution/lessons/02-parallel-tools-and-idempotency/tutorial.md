# Parallel Tool Execution & Idempotency

> **Track:** Core Architecture · **Target Video Length:** 4 min · **Kind:** Concept

## Why This Matters

A model can ask for several tools in one reply. That is useful: it can check two deliveries at once instead of waiting for each. But look at this reply:

```json
[
  { "id": "call_1", "tool": "request_refund",
    "args": { "order_id": 1043, "reason": "damaged",
              "evidence": "the shade came cracked" } },
  { "id": "call_2", "tool": "request_refund",
    "args": { "order_id": 1043, "reason": "damaged",
              "evidence": "came cracked" } }
]
```

It is one refund, requested twice. Our code runs both calls at the same time. Each one looks up the order, sees that it hasn't been refunded, and pays. The customer gets $178 for an $89 lamp.

Some payment services stop this one themselves: Stripe [refuses to refund more than was paid](https://docs.stripe.com/api/refunds/create). Don't count on that for other actions. Store credit, emails and replacement lamps have no such limit.

We wrote this reply by hand. You don't need a model to do it, though. A customer who presses the button twice, or a retry after a timeout, sends the same action twice as well.

---

## Mental Model

Two calls can ask for one action. Their IDs differ, and here even their quotes differ. What they have in common is **the thing they do**: refund order 1043.

So give the action a name, and send that name with the payment as its **idempotency key**. A payment service that has finished a request with that key doesn't pay again. It returns the first answer.

![Two calls with different IDs and different quotes. Our code gives both the same key, refund:1043, so one refund of $89 is paid.](./figures/one-key.svg)

An action that is safe to repeat like this is called **idempotent**.

---

## Worked Example

### 1. Run look-ups together and actions in order

```text
function run_calls(session, calls):
  results = {}
  together, for each call that only reads:
    results[call.id] = run_tool(session, call)
  in order, for each call that acts:
    results[call.id] = run_tool(session, call)
  return one result for each call, with its id
```

`run_tool` never throws. If a tool fails, it returns a result that says so, and the other calls keep theirs.

Your code decides how the calls run, not the provider. [Anthropic's guide](https://platform.claude.com/docs/en/agents-and-tools/tool-use/parallel-tool-use) gives the same advice: look-ups that don't depend on each other are usually safe to run together, and tools with side effects may be better in order.

Look-ups that take 140, 300 and 280 ms need 720 ms in a row, but only about 300 ms together. Those times are made up. The rule isn't: together, you wait only for the slowest.

### 2. Don't stop at "in order"

Running actions in order already fixes our reply. By the time the second call runs, the order is marked as refunded, so nothing more is paid.

But that only works inside one reply. If the customer pressed the button twice, two requests are running, perhaps on two servers. Each has one call, in perfect order, and both look up the order before either has paid.

### 3. Build the key from the action

We ran the two calls through four versions of the refund tool:

| Key sent with the payment | Both at once | One after the other |
| :--- | ---: | ---: |
| No key | $178 | $89 |
| The call's ID: `call_1`, `call_2` | $178 | $89 |
| All the arguments | $178 | $89 |
| The action: `refund:1043` | **$89** | **$89** |

- **The call's ID** is new each time the model asks. It only helps when your own code retries the same call.
- **All the arguments** looks careful, but the model wrote the quote a little differently the second time.
- **The action** is the same both times, because it leaves out everything that may change.

This is why [the last lesson](../01-designing-atomic-tool-contracts/tutorial.md) had `key = "refund:" + order_id` in the tool. Our code builds it. The model never sees it.

[Run it yourself](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/core/04-tool-calling-execution/lessons/02-parallel-tools-and-idempotency/data). It needs no model, and the payment service in it is a small stand-in.

### 4. Answer every call

The second call didn't pay anything, but the model still asked, and it needs an answer. Both [OpenAI](https://developers.openai.com/api/docs/guides/function-calling.md) and [Anthropic](https://platform.claude.com/docs/en/agents-and-tools/tool-use/parallel-tool-use) want one result for each call:

```json
[
  { "id": "call_1", "result": "refunded $89.00, refund re_1" },
  { "id": "call_2", "result": "refunded $89.00, refund re_1" }
]
```

Both results name the same refund, `re_1`. That tells the model there was one refund, not two.

The tool from the last lesson can't do this yet. By the second call the order can't be refunded any more, so the tool would send a finished refund to a person as `outside policy`. Save the refund's ID, and look for it before that check:

```text
if order.refund_id:
  return refund_message(order)    # "refunded $89.00, refund re_1"
if not order.auto_refundable:
  return to_person("outside policy")

...the other checks...

refund = issue_refund(order_id, order.amount_cents, key = "refund:" + order_id)
order  = mark_refunded(order_id, refund.id)
return refund_message(order)
```

If both calls run at the same moment, the payment service may not have an answer yet. Stripe can return a [`409`, which means the first request is still running](https://docs.stripe.com/error-low-level). `issue_refund` should wait a little, then ask again with the same key.

For Claude, put all the results in one message. Anthropic warns that sending them separately teaches it to stop asking for tools together.

---

## Common Pitfalls

- **A key that is too wide.** With `refund:1043`, an order can be refunded once. If you refund single items, two real refunds on one order would share a key. Name the item too: `refund:1043:item_2`.
- **A random key made inside the tool.** Each call makes a new one, so nothing ever matches. Random keys work only if you save the key first and use the same one again.
- **A new key after an error.** You may not know whether the money moved, and [Stripe can return the same `500` again](https://docs.stripe.com/api/idempotent_requests) for the same key. Look the refund up first. A new key could pay twice.
- **Relying on the key for ever.** [Stripe may remove a key](https://docs.stripe.com/api/idempotent_requests) once it is 24 hours old. Keep the check that the order hasn't been refunded.
- **Turning parallel calls off and stopping there.** Both providers let you do it. It prevents two calls in one reply, but not a second reply, a second request or a retry. It also makes look-ups slower.

---

## Key Takeaway

> **Expect every action to be requested twice. Give both requests the same key.**
