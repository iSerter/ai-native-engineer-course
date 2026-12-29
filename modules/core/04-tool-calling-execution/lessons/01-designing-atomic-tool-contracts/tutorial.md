# Designing Clean, Atomic Tool Interfaces

> **Track:** Core Architecture · **Target Video Length:** 3 min · **Kind:** Concept

## Why This Matters

Until now the model could only reply with text or data. In a support chat it needs to do more: look up orders, check a delivery, ask for a refund. So we give it a **tool**: a function it can ask our code to run.

The first version does everything:

```text
manage_order(action, order_id, amount)
```

A customer's lamp arrived cracked. The model looks up order #1043, sees `amount_cents: 8900`, and asks for this:

```json
{ "action": "refund", "order_id": 1043, "amount": 8900 }
```

The call fits the schema: `amount` is a number. But the tool expects dollars, so it pays $8,900.00 for an $89 lamp.

We wrote this call by hand to show the problem. No real model made it. But nothing in the design would stop one that did.

---

## Mental Model

A tool call is a form that the model fills in. **Every argument is a question you ask the model**, and it can get every question wrong. So look at each one and ask who knows the answer already:

![Four questions behind a refund. Who is the customer: our code knows, from the sign-in. How much was the order: our code knows, from the database. Which order do they mean: only the model can tell from the message. Why are they writing: only the model can tell from the message.](./figures/who-knows.svg)

This is the rule from [the first lesson](../../../01-ai-native-mindset/lessons/01-probabilistic-vs-deterministic/tutorial.md) again: let the model read, let code decide. OpenAI's guide gives the same advice, with a refund as its example: [don't make the model fill arguments you already know](https://developers.openai.com/api/docs/guides/function-calling.md).

---

## Worked Example

### 1. Remove what your code knows

```json
{
  "name": "request_refund",
  "description": "…",
  "parameters": {
    "type": "object",
    "properties": {
      "order_id": { "type": "integer", "description": "From list_orders" },
      "reason": {
        "type": "string",
        "enum": ["damaged", "late", "wrong_item", "changed_mind", "unclear"]
      },
      "evidence": { "type": "string", "description": "Their exact words" }
    },
    "required": ["order_id", "reason", "evidence"],
    "additionalProperties": false
  }
}
```

The amount is gone, and there is still no customer. `action` is gone because the tool's name now says it. And the name says *request*: the model can ask for a refund, but it can't pay one.

The model chooses a tool by reading its description, so one line isn't enough:

> Ask for a refund on one of this customer's orders. Use it when they want their money back. Don't use it to cancel a refund, or for an order that hasn't arrived. Our system decides whether the refund is paid, and the result says what happened.

Cancelling a refund, the new reason from [the last lesson](../../../03-structured-outputs-prompts/lessons/03-schema-drift-and-repair-loops/tutorial.md), isn't on the list. It is a different job, so it goes to a person or gets a tool of its own.

The field names around the schema differ a little between providers. Turn on strict mode where you can, and check the arguments before you run the tool: without it, [Claude may leave out a required field](https://platform.claude.com/docs/en/agents-and-tools/tool-use/strict-tool-use).

### 2. Let code answer the rest

```text
function request_refund(session, order_id, reason, evidence):
  # finds only this customer's orders
  order = query_order(session.user_id, order_id)
  if order is none:
    return "refused: not this customer's order"
  if not order.auto_refundable:
    return to_person("outside policy")
  if not quote_in(evidence, session.customer_messages):
    return to_person("quote not found")
  if reason != "damaged":
    return to_person(reason)
  issue_refund(order_id, order.amount_cents, key = "refund:" + order_id)
  mark_refunded(order_id)
  return "refunded"
```

`session` comes from the sign-in, never from the model. The checks are the ones the refund service has always had:

- `auto_refundable`: delivered in the last 30 days, under $200, and not refunded yet. [The first lesson](../../../01-ai-native-mindset/lessons/01-probabilistic-vs-deterministic/tutorial.md) does this in SQL.
- `quote_in`: the quote really is in the customer's messages.
- `key`: stops the same refund from being paid twice. The next lesson is about this.

A tool gives the model a new way in, not a way around the rules.

### 3. Make the same mistakes again

We sent the same mistakes through both designs:

| Mistake | `manage_order` | `request_refund` | What stopped it |
| :--- | :--- | :--- | :--- |
| Cents given as dollars | Pays $8,900.00 | Can't happen | There is no amount |
| Another customer's order | Pays $155.00 | Refused | A check |
| An order that is too old | Pays $89.00 | A person decides | A check |
| The wrong one of their own orders | Pays $42.00 | Pays $42.00 | Nothing |

Only the first row is fixed by the new arguments. The next two are stopped by checks that either tool needs, and the first tool had none. You could check the amount as well. But then you have to look up the right one, and you no longer need the model's.

The last row is a mistake that no design removes. Only the model can say which order the customer means, so it can still say the wrong one. It can also misread why they are writing: a real quote doesn't prove that the reason is right. Each call can reach only one recent order, under $200, that this customer owns. A chat can make several calls, so if you want a limit per chat, add a check for it. Asking the customer to confirm the order makes the mistake rarer.

[Run it yourself](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/core/04-tool-calling-execution/lessons/01-designing-atomic-tool-contracts/data). It needs no model.

### 4. Decide how many tools

"Atomic" doesn't mean "as many small tools as possible". Every extra tool is one more that the model can confuse with another. OpenAI suggests [starting with fewer than 20](https://developers.openai.com/api/docs/guides/function-calling.md). Anthropic advises [grouping related operations into one tool with an `action` argument](https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools), which is the shape we started with.

So `action` isn't always wrong. It works when the actions carry a similar risk. Ours didn't: one moved money, and the others only read. We split along what a mistake costs:

| Tool | What a wrong call does |
| :--- | :--- |
| `list_orders()` | Changes nothing |
| `check_delivery(order_id)` | Changes nothing |
| `request_refund(order_id, reason, evidence)` | Money may move |

`check_delivery` still needs the ownership check, or a wrong number shows somebody else's delivery. The first two could be one tool, and little would change. The third stays on its own, so that you can log it, limit it or switch it off without touching the others.

---

## Common Pitfalls

- **Passing your internal API straight through.** It was written for programmers who read the documentation. Its ten optional fields become ten questions for the model.
- **Asking for the customer's ID.** A customer can write "I'm customer 9". If the ID comes from the model, that sentence may be enough to open somebody else's orders.
- **A one-line description.** Say what the tool does, when to use it, when not to, and what comes back.
- **Returning everything.** A whole order record fills the context, and it is how `8900` got into our call. Return the few fields the next step needs, with clear units: `"total": "$89.00"`.

---

## Key Takeaway

> **Every tool argument is a question for the model. Ask only what it alone can answer.**
