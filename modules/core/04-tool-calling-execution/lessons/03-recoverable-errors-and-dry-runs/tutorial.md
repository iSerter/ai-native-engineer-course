# Recoverable Tool Errors & Read/Write Separation

> **Track:** Core Architecture · **Target Video Length:** 3 min · **Kind:** Concept

## Why This Matters

A customer wants a refund for order 1043. The model swaps two digits and asks about 1034. Our tool finds nothing, crashes, and sends this back as the result:

```text
TypeError: Cannot read properties of undefined (reading 'cents')
```

A programmer with the source code could find the problem. The model has only this line. It doesn't say that the order number was wrong, so the model may send the same call again, or tell the customer that refunds are broken.

Now take the opposite case. In [the first lesson of this module](../01-designing-atomic-tool-contracts/tutorial.md), the model picked the wrong one of the customer's own orders. Nothing crashed, and $42 was paid for a lamp that was fine.

One mistake was cheap, but the model couldn't fix it. The other was easy to fix, but nobody saw it until the money had moved.

---

## Mental Model

The model will make mistakes. Give it a place where they cost nothing, and tell it enough to correct them:

![The model prepares a refund. If something is wrong, an error says what to fix and the model tries again. If all is well, the customer sees the plan. Only the customer's yes pays the refund.](./figures/before-the-line.svg)

Everything before the customer's "Yes" can go wrong for free. That gives us two jobs: write errors that help, and move the payment to the right.

---

## Worked Example

### 1. Say what to do next

An error for a model is an instruction. Ask who can fix the problem, and say so:

| Problem | Who can fix it | What the tool returns |
| :--- | :--- | :--- |
| There is no order 1034 | The model | This customer has no order 1034. Call list_orders and use a number from there. |
| The carrier's site is down | Time | Delivery status isn't available right now. Don't call again. Tell the customer to try later. |
| The order is 47 days old | A person | A person has to decide this one, and has been told. Don't ask again. |

Only the first asks for another try. When time is the cure, let your code retry before the model hears about it.

Mark the result as an error if your provider has a field for it. Claude's is [`is_error`](https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls), and Anthropic's guide asks for the same kind of message: what went wrong, and what to try next. It also says to limit how many retries your loop allows. A clear error gives the model something to work with. It doesn't guarantee a good second try.

### 2. Split the refund in two

Until now our code decided about the refund, but it paid in the same step. Now the model's tool stops just before the payment:

```text
function prepare_refund(session, order_id, reason, evidence):
  problem = check_refund(session, order_id, reason, evidence)
  if problem is for the model:
    return error(problem.message)         # says what to do next
  if problem is for a person:
    to_person(problem.message)
    return "A person has to decide this one, and has been told..."

  order = query_order(session.user_id, order_id)
  save_plan(session.user_id, order_id, reason, order.amount_cents)
  return "Ready to refund $89.00 for the desk lamp, order 1043.
          Nothing is paid until the customer confirms."
```

`check_refund` holds the checks from the last two lessons, with one change. An invented quote used to go to a person. Now it goes back to the model, which can copy the right words itself.

Running an action without doing it, to see what would happen, is called a **dry run**. Keeping the two apart is **read/write separation**: the model's tools can look things up and prepare, but only the customer's click changes something that matters.

### 3. Let the customer's click pay

Our code shows the plan: the amount, the item and the reason. "No" deletes it, and a new plan replaces the old one, so a refused refund can't be paid later. "Yes" runs this:

```text
function confirm_refund(session, plan_id):
  plan = load_plan(session.user_id, plan_id)    # only this customer's plan
  if plan is none:
    return "This refund is no longer open. Please ask again."

  order = query_order(session.user_id, plan.order_id)
  if order.refund_id:
    return refund_message(order)
  if not order.auto_refundable or order.amount_cents != plan.amount_cents:
    to_person("changed since the customer saw the plan")
    return "Something has changed since then. A person will look at it."

  refund = issue_refund(plan.order_id, plan.amount_cents,
                        key = "refund:" + plan.order_id)
  return refund_message(mark_refunded(plan.order_id, refund.id))
```

**This function is not in the model's list of tools.** If it were, the model could say yes for the customer. Its messages are written for the customer too, not for the model.

### 4. Make the mistakes again

We wrote the calls by hand and sent them through both functions:

| What happens | Paid |
| :--- | ---: |
| The model prepares order 1034, which doesn't exist | $0 |
| The model leaves out the quote, or invents one | $0 |
| The model prepares another customer's order | $0 |
| The model prepares the wrong lamp, and the customer says no | $0 |
| Somebody presses "Yes" on that refused plan | $0 |
| The model prepares the right lamp, and the customer says yes | $89 |
| The customer presses "Yes" again | $0 more |

The fourth row is the mistake that the first lesson couldn't stop. It still happens. But now the customer reads "$42.00 for the table lamp" before anything is paid.

Don't expect the customer to catch everything. If the model reads "I changed my mind" as `damaged`, the mistake is in their favour, and they may well say yes. The 30 days, the $200 limit and the other checks still have to do their work.

[Run it yourself](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/core/04-tool-calling-execution/lessons/03-recoverable-errors-and-dry-runs/data). It needs no model.

---

## Common Pitfalls

- **Saying "failed" when you don't know.** If the payment times out, the money may have moved. Say "We don't know yet whether this was paid", look the refund up, and don't invite another try.
- **An error that tells too much.** Order 2210 exists, but it belongs to somebody else. Return the same message as for an order that doesn't exist. And keep stack traces in your logs, because they show how your system is built.
- **Trusting an old plan.** A plan made last week may be for an order that is now too old, or that has a new price. When the customer confirms, check again whatever can change.
- **Asking about everything.** If every look-up needs a "Yes", people stop reading and press it. Ask only before something that is hard to undo.

---

## Key Takeaway

> **Let the model make its mistakes before the action, and tell it how to fix them.**
