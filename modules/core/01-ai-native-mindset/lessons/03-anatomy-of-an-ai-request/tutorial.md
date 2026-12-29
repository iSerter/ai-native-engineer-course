# Anatomy of an AI Request Lifecycle

> **Track:** Core Architecture · **Target Video Length:** 3 min · **Kind:** Concept

## Why This Matters

On Monday morning, six customers write to support. All six say the same thing: "Where is my refund?"

The log has a line like this for each of them:

```text
09:14:07  POST /refunds  200
```

It says a request came in and a response went out. It doesn't say what happened in between, so the first guess is usually the model, and someone starts rewording the prompt.

Here is what actually went wrong:

| Customer | What happened | Where |
| :---: | :--- | :--- |
| 1 | Their session had expired, and the page hid the "please sign in" message | Input |
| 2 | The courier never sent a delivery date, so the order looked ineligible | Context |
| 3 | "It came in pieces" was read as a wrong item | Model |
| 4 | They typed a curly apostrophe, the model quoted a straight one, and the quote check said no match | Validation |
| 5 | The payment service was down, and nobody tried again | Action |
| 6 | The refund was paid, but saving the record failed, so support saw nothing | State |

A better prompt might help one of them. The other five have ordinary bugs with ordinary fixes. You only see that if you can name the stage that failed.

---

## Mental Model

A request to an AI feature goes through six stages. Each one takes a small, known thing and hands over another. Each one also has a known way to stop.

![Six stages in a row: input, context, model, validation, action and state. Only the model has a dashed outline. The first five can stop early, and every path ends in state, where the record is saved.](./figures/six-stages.svg)

| Stage | Job | Hands over | If it can't |
| :--- | :--- | :--- | :--- |
| **1. Input** | Check who is asking and what they sent | A signed-in user, an order number, a message | Ask them to sign in, or say what is missing |
| **2. Context** | Load the facts and apply the rules code can decide | An eligible order and its amount | Say "not found", or send to a person |
| **3. Model** | Read the message | A reason and a quote | Try once more, then send to a person |
| **4. Validation** | Check the reply before anything trusts it | A reply that passed | Try once more, then send to a person |
| **5. Action** | Change something in the world, once | A refund number | Try again with the same key, then send to a person |
| **6. State** | Save what happened | A finished record | Raise an alert |

Five of the six have a solid outline, because the same input should always give the same result or a clear error. You can test them with fixed examples and no model. Only stage 3 is a guess. You can't prove a guess right with one test, so you measure it on many examples instead.

---

## Worked Example

Order #1043 again: a lamp delivered six days ago, with a cracked shade. Here is what each stage hands to the next.

```text
1 Input       user 7, order 1043, "…the shade came cracked. Support told me…"
2 Context     amount_cents = 8900, eligible
3 Model       { "reason": "damaged", "evidence": "the shade came cracked" }
4 Validation  shape ok, quote found, reason is "damaged"
5 Action      refund re_1, key "refund:1043"
6 State       order marked as refunded, record saved
```

### One function, six stages

```text
function handle(request):
  record = new_record(request)
  try:
    record.stage = "input"
    user, order_id, message = read_input(request)

    record.stage = "context"
    order = load_eligible_order(user, order_id)

    record.stage = "model"
    record.reply = call_model(message)

    record.stage = "validation"
    check_reply(record.reply, message)

    record.stage = "action"
    record.outcome = "started"
    save(record)                          # leave a trace before money moves
    record.refund = refund(order, key = "refund:" + order_id)

    record.stage = "state"
    mark_refunded(order)
    record.outcome = "refunded"
  on stop(outcome):
    record.outcome = outcome              # a failure we planned for
  on any other error:
    record.outcome = "error"
    alert(record)
  finally:
    save(record)
  return record.outcome
```

The line that sets `record.stage` looks too simple to matter. It is the difference between "refunds are broken" and "validation is stopping refunds". Each helper turns the failures it knows about into a `stop` with a name of its own: `sign in`, `delivery date missing`, `payment not confirmed`.

Customer 6 is the reason for the save in the middle. If the last save fails, the record still says `action`, `started`. That means money may have moved, so someone looks the refund up. And if that first save fails, nothing is paid.

The retry from [the budgets lesson](../02-latency-token-reliability-budgets/tutorial.md) goes around stages 3 and 4, and is left out here to keep the shape clear.

### The record that answers support

Requests that stop early are saved too. This is customer 4:

```json
{
  "order_id": 1051,
  "message": "It doesn’t work, the shade is cracked",
  "stage": "validation",
  "outcome": "quote not found",
  "prompt_version": "refund_reason@3",
  "reply": { "reason": "damaged", "evidence": "It doesn't work" },
  "attempts": 2,
  "ms": { "input": 3, "context": 22, "model": 1150, "validation": 2 },
  "tokens": { "input": 238, "output": 36 }
}
```

The times are illustrative. It takes a minute to see the problem. The model answered well, twice, and validation turned it down both times. The customer had typed `doesn’t` and the model wrote `doesn't`. The fix is one line in `quote_in` that treats both apostrophes as the same, and a test that needs no model:

```text
test "quotes match whichever apostrophe is used":
  message = "It doesn’t work, the shade is cracked"
  reply   = { reason: "damaged", evidence: "It doesn't work" }
  expect check_reply(reply, message) to pass
```

### The one failure that stops nothing

Customer 3's record also says `validation`, with the outcome `wrong_item`. The code did its job: only damaged items are refunded automatically, so the ticket went to a person. The mistake happened one stage earlier, and nothing stopped it, because a wrong reading looks exactly like a right one.

That is what makes stage 3 different. The other five can tell you when they fail, if you give each failure its own name. Customer 2's record should say `delivery date missing`, not `outside policy`. In SQL a missing date makes the 30-day check `NULL` rather than false, so test for it on its own.

The model can't tell you, so you have to go and look. Compare saved replies with what customers wrote, and keep the misread ones as examples to measure the next prompt against.

### Pressing the button twice

A customer who sees an error presses the button again, and now two requests are running for one refund. Both can load the order before either has paid, so both pass the check in stage 2.

The key in stage 5 stops the second payment. It is built from the order, so both requests send `refund:1043`. A payment service that supports idempotency keys treats them as one refund. Stripe, for example, [saves the first response for a key and returns it again](https://docs.stripe.com/api/idempotent_requests). Three details are easy to miss, and [Stripe's error guide](https://docs.stripe.com/error-low-level) covers the first two:

- **The first request is still running.** The second can get a `409`. Wait, then try again with the same key.
- **The payment service returned a `500`.** You don't know whether the money moved, and the same key can return the same error again. Look the refund up before you do anything else. Never switch to a new key.
- **The key has expired.** Stripe removes keys once they are at least 24 hours old. Keep `refunded_at IS NULL` in your query as well.

---

## Common Pitfalls

- **Blaming the model first.** Look at the stage in the record before you touch the prompt. A prompt change can't fix an expired session.
- **Saving only the successes.** The requests that stopped early are the ones you will be asked about. Save a record for each of them too.
- **Making a new key for every attempt.** A random key makes each retry look like a new refund, and you may pay twice. Build the key from the thing that must happen once.
- **Checking the caller after the model.** Ownership and limits belong in the first two stages. Then a request that was never allowed costs no tokens.
- **Keeping customer messages forever.** The record holds a customer's words. Store only what you need, limit who can read it, and delete it on a schedule.

---

## Key Takeaway

> **Name the stage that failed before you change the prompt.**
