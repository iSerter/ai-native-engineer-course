# Probabilistic vs. Deterministic Design

> **Track:** Core Architecture · **Target Video Length:** 3 min · **Kind:** Concept

## Why This Matters

Most production bugs in AI features happen because engineers call an LLM the same way they call a database or a REST service. A SQL query either returns the exact row or raises a typed error. A language model samples from a probability distribution: given the same prompt twice, it can return valid JSON on Monday and a polite paragraph on Tuesday.

Imagine an e-commerce support service that processes refund tickets. A customer writes:

> "My desk lamp arrived with a cracked shade — order #1042. Can I get a refund?"

If you hand that message, the customer's order history, and your refund policy to a single prompt and tell the model *"decide whether to refund and return JSON"*, the prototype works ten times in a row. Then on request eleven, the model returns:

```text
Sure! Order #1042 was delivered 6 days ago and the shade arrived cracked, so it qualifies for a full refund.
```

The answer is polite and accurate—and the downstream `JSON.parse()` call still throws an exception. Worse, even when the JSON parses, nothing stopped the model from misreading a 30-day return window or approving a refund for an order that belongs to another user.

---

## Mental Model

Build AI features as a **split pipeline**: deterministic code forms the rails, and the LLM sits inside one small, schema-checked island.

```text
┌──────────────────────────── Deterministic Rails (Code) ────────────────────────────┐
│                                                                                    │
│  [Auth & SQL Lookup] ──▶ ╭─── Probabilistic Island (LLM) ───╮ ──▶ [Schema & Gate] │ ──▶ [Refund / Handoff]
│  order + policy rules    │  Read messy text, extract JSON   │     validate + check │     idempotent action
│                          ╰──────────────────────────────────╯                      │
└────────────────────────────────────────────────────────────────────────────────────┘
```

- **Deterministic rails (solid blue):** Authentication, ownership checks, database queries, date arithmetic, schema validation, branching logic, and side effects. Same input, same result, every time.
- **Probabilistic island (dashed violet):** Only the slice of work that requires interpreting unstructured language—classifying intent, extracting structured fields, or drafting human-readable text.

### When NOT to Use an LLM

Before adding a model call to any request path, test whether ordinary code already solves the sub-problem:

| Sub-problem | Use deterministic code | Use a probabilistic model |
| :--- | :--- | :--- |
| **Authorization & policy** | Check JWT claims, order ownership, 30-day window, and dollar caps in code and SQL. | Never ask a prompt to enforce permissions or financial limits. |
| **Exact lookups & arithmetic** | Query order status, compute tax or totals, match exact SKUs or regex patterns. | Models approximate math and hallucinate IDs under pressure. |
| **Ambiguous natural language** | Brittle keyword lists break on phrasing like *"came in pieces"* or *"broken out of the box"*. | Classify intent, map free text to an enum, or extract fields into a [JSON Schema](https://json-schema.org/draft/2020-12/json-schema-core). |

If a rule can be expressed as a SQL `WHERE` clause, an `if` statement, or a regular expression, keep it out of the prompt. It will be faster, cheaper, testable with unit tests, and 100% reproducible.

---

## Worked Example

Let's refactor the refund triage service for `order_1042` into deterministic rails around one bounded model call.

### 1. Deterministic Rails: Load Facts and Policy First

Never let the model guess whether an order is eligible. Compute eligibility in SQL before the model ever runs:

```sql
SELECT
  id,
  amount_cents,
  status,
  (
    status = 'delivered'
    AND refunded_at IS NULL
    AND delivered_at >= NOW() - INTERVAL '30 days'
    AND amount_cents <= 20000
  ) AS auto_eligible
FROM orders
WHERE id = 'order_1042'
  AND customer_id = :authenticated_user_id;
```

If no row returns, fail closed with `404`—the model is never called. If `auto_eligible` is `false`, route straight to the standard support queue without spending tokens on an auto-refund path.

### 2. Probabilistic Island: Extract Only What Code Cannot Parse

The only ambiguous part of the request is the customer's free-text message. Narrow the model's job to returning a strict JSON contract:

```json
{
  "type": "object",
  "required": ["reason", "item_damaged", "confidence"],
  "additionalProperties": false,
  "properties": {
    "reason": { "enum": ["damaged", "late", "wrong_item", "other"] },
    "item_damaged": { "type": "boolean" },
    "confidence": { "type": "number", "minimum": 0, "maximum": 1 }
  }
}
```

For `"My desk lamp arrived with a cracked shade — order #1042. Can I get a refund?"`, the model returns:

```json
{
  "reason": "damaged",
  "item_damaged": true,
  "confidence": 0.94
}
```

### 3. Deterministic Gate: Validate, Decide, and Act

Your code validates the payload against the schema, applies the business threshold, and triggers the side effect—or hands off cleanly to a human agent:

```text
function handle_refund_ticket(user_id, order_id, message):
  order = query_order_with_policy(user_id, order_id)     // SQL rail
  if order is null: return error(404)
  if not order.auto_eligible: return route_to_human(order_id, "ineligible")

  raw = call_model(extract_prompt(message), schema = TicketExtraction)
  extraction = validate_schema(raw, TicketExtraction)    // deterministic gate
  if extraction is invalid:
    return route_to_human(order_id, "invalid_model_output")

  if extraction.reason == "damaged" and extraction.confidence >= 0.85:
    return issue_refund(order.id, order.amount_cents)    // action layer
  else:
    return route_to_human(order_id, "low_confidence_or_non_damage")
```

Notice what the model **never** touches: database credentials, refund policy thresholds, dollar amounts, or the payment API. Even if the model returns nonsense or gets tricked by hostile text in the ticket, the worst possible outcome is routing the ticket to a human reviewer.

---

## Common Pitfalls

- **Hiding policy rules inside a system prompt.** Writing *"Only approve refunds under $200 within 30 days"* in English turns a hard financial rule into a polite suggestion. Enforce thresholds in SQL and code.
- **Letting the model parse IDs or compute totals.** Extract `order_id` from structured request parameters (or validate any extracted ID against the authenticated user's orders in the database) rather than trusting raw model text.
- **Treating schema failure as a crash instead of a state.** Because model output is probabilistic, invalid JSON or low confidence is an expected branch—always wire a deterministic fallback such as a bounded retry or human queue.
- **Reaching for an LLM when a regex or lookup table suffices.** Every unnecessary model call adds hundreds of milliseconds of latency, ongoing token cost, and non-deterministic failure modes.

---

## Key Takeaway

> **Put deterministic code on the rails and keep the model inside a small, schema-checked island.**
