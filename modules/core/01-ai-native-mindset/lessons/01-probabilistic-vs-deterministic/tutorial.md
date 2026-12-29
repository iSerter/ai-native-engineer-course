# Probabilistic vs. Deterministic Design

> **Track:** Core Architecture · **Target Video Length:** 3 min · **Kind:** Concept

## Why This Matters

A support service refunded $89.00 this morning for a desk lamp with a cracked shade, order #1042. The store refunds damaged items for 30 days. This lamp was delivered 47 days ago.

Nothing broke. There was no exception, no failed request and no alert. The code that approved it was one prompt:

```text
You handle refunds for our store. Approve a refund only if:
- the customer owns the order
- the order was delivered in the last 30 days
- the total is under $200
- the item arrived damaged

Order: #1042, desk lamp, $89.00, delivered 47 days ago
Message: "My desk lamp arrived last month and the shade came cracked.
Support told me it would be fine. Can I get a refund?"

Reply as JSON: { "approve": true or false }
```

The model replied `{ "approve": true }`. That is valid JSON, it matches the schema, and it is the wrong decision.

Most providers can now hold a reply to a JSON Schema, which solves a real problem: your parser rarely sees surprises. But a schema describes the shape of an answer, not whether the answer is right. OpenAI's guide says your application still has to [validate any business rules that the schema does not express](https://developers.openai.com/api/docs/guides/structured-outputs.md).

---

## Mental Model

Send the same ticket again and you may get a different answer. Send it a hundred times and you can get a spread.

![One refund ticket sent a hundred times to the same prompt. Most replies refuse the refund and some approve it. The spread is illustrative.](./figures/run-it-again.svg)

This is the difference that matters:

- **Deterministic code** looks an answer up or works it out. The same input gives the same output, so one test tells you how it behaves.
- **A probabilistic model** samples an answer. The same input can give different outputs, so one good reply tells you very little about the next one.

Some models let you set the temperature to 0, which narrows the spread. [Many newer ones reject the setting](https://platform.claude.com/docs/en/build-with-claude/thinking/reference/configuration). Either way, it doesn't make the answer correct. A model can be wrong the same way every time, and rewording the message can still change the result.

So for each thing you ask of a model, ask one question first: **could code decide this?**

| Line in the prompt | Could code decide it? | Where it belongs |
| :--- | :--- | :--- |
| The customer owns the order | Yes, compare two IDs | SQL |
| Delivered in the last 30 days | Yes, compare two dates | SQL |
| The total is under $200 | Yes, compare two numbers | SQL |
| The item arrived damaged | No, it is written in the customer's own words | Model |

![Three rules leave the prompt and become conditions in a SQL query. One question stays with the model: why is the customer writing?](./figures/rules-to-code.svg)

Three of the four rules never needed a model. The fourth does: customers write "came in pieces", "the shade is cracked" and "it's in bits", and no `WHERE` clause can read all of those.

---

## Worked Example

Here is the same refund service with each decision in its place.

### 1. Code decides what it can

```sql
SELECT
  amount_cents,
  (
    status = 'delivered'
    AND refunded_at IS NULL
    AND delivered_at >= NOW() - INTERVAL '30 days'
    AND amount_cents < 20000
  ) AS auto_refundable
FROM orders
WHERE id = :order_id
  AND customer_id = :user_id;
```

No row means this customer has no such order, so the service returns "not found". For order #1042, `auto_refundable` is `false`: 47 days is more than 30. The ticket goes to a person, and the model is never called.

### 2. The model reads what code can't

Order #1043 is the same lamp, delivered 6 days ago, so it passes the query. Now there is something worth asking a model: why is this customer writing?

> My desk lamp arrived last week and the shade came cracked. Support told me it would be fine. Can I get a refund?

The new prompt has no policy in it:

```text
You read messages from customers of our store who ask for a refund.
Say why this customer is writing, and copy the exact words that show it.

Reasons:
- damaged: the item arrived broken, cracked or marked
- late: it arrived after the promised date
- wrong_item: it is not what they ordered
- changed_mind: nothing is wrong with it
- unclear: the message doesn't say, or says more than one of these
```

A schema keeps the reply to that list:

```json
{
  "type": "object",
  "properties": {
    "reason": {
      "type": "string",
      "enum": ["damaged", "late", "wrong_item", "changed_mind", "unclear"]
    },
    "evidence": { "type": "string" }
  },
  "required": ["reason", "evidence"],
  "additionalProperties": false
}
```

There is no `approve` field. The model isn't asked to decide anything, so it can't. `unclear` gives it an honest way out, and `evidence` asks for the customer's exact words:

```json
{ "reason": "damaged", "evidence": "the shade came cracked" }
```

### 3. Code checks the reading, then acts

```text
function handle_refund(user_id, order_id, message):
  order = query_order(user_id, order_id)
  if order is none:
    return not_found()
  if not order.auto_refundable:
    return send_to_person("outside policy")

  reply = call_model(read_prompt, message, schema = RefundReason)
  if not finished(reply) or not matches_schema(reply):
    return send_to_person("no usable reply")
  if not quote_in(reply.evidence, message):
    return send_to_person("quote not found")

  if reply.reason == "damaged":
    issue_refund(order_id, order.amount_cents)
    mark_refunded(order_id)
    return refunded()
  return send_to_person(reply.reason)
```

`quote_in` ignores case and spacing, and rejects quotes shorter than two words. `finished` checks why the model stopped, because a [refusal or a reply cut off by the token limit](https://platform.claude.com/docs/en/build-with-claude/structured-outputs/troubleshooting) might not match your schema, even with structured outputs.

![The finished service. A query checks the order, the model reads the message, code checks the reply, then the refund is issued. Every check can send the ticket to a person instead.](./figures/pipeline.svg)

Run order #1042 through this a hundred times and it stops at the same line a hundred times.

### What can still go wrong

The model can still misread a message, and a customer can still say something untrue. The quote check catches invented evidence, not a wrong interpretation. What changed is the cost of a mistake. Before, one bad reply could refund any order. Now the worst case is one refund, under $200, on a recent order that this customer really owns. (Two requests at the same moment could still both pay. [Lesson 3](../03-anatomy-of-an-ai-request/tutorial.md) closes that gap.) The model can be wrong, and your code decides how wrong.

---

## Common Pitfalls

- **Writing a rule in the prompt and calling it enforced.** "Only approve orders under $200" is a request. `amount_cents < 20000` is a rule. If breaking it costs money or leaks data, it belongs in code.
- **Asking the model how sure it is.** A field like `"confidence": 0.94` is more generated text. Models [tend to be overconfident](https://arxiv.org/abs/2306.13063) when they state their own confidence. Ask for evidence that code can check.
- **Testing once.** One correct reply shows that a correct reply is possible. Run the same input many times and count.
- **Treating a bad reply as a crash.** Refusals, cut-off replies and failed checks are normal events. Give each one a route, such as a person or a single retry.

---

## Key Takeaway

> **Let the model read. Let code decide.**
