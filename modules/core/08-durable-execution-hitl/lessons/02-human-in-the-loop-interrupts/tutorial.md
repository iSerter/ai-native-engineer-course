# Human-in-the-Loop Approval Interrupts

> **Track:** Core Architecture · **Target Video Length:** 4 min · **Kind:** Concept

## Why This Matters

Customer 7 answers [our letter](../01-checkpointing-and-crash-recovery/tutorial.md). All three lamps in order 1107 have cracked shades, and the customer wants the $267 back.

Our service pays refunds under $200 by itself. This one needs a person. It's five in the afternoon, and Eva, who decides about refunds, has gone home.

The simplest code waits:

```text
answer = wait_for_person("Refund $267 for order 1107?")
if answer is yes: pay()
```

During the night, we deploy a new version. The program restarts, and the waiting line is gone. In the morning Eva presses "Approve", and nothing happens. Nobody is waiting for that answer any more.

---

## Mental Model

Don't wait. Save the question and stop. The answer starts a new run, and that run knows only what was saved:

![At 17:00 the first run saves the question and ends. For 16 hours nothing runs. At 9:00 Eva approves, and a second run checks the order again and pays.](./figures/two-runs.svg)

Stopping a workflow for a person is often called an **interrupt**. The pause can take a minute or two days, and it costs nothing, because no program is running.

But the world doesn't stop with it. In 16 hours, the order can change. So the second run looks again before it pays.

---

## Worked Example

### 1. Save the question

`to_person` was one line in the earlier modules. This is what it saves:

| Field | Value |
| :--- | :--- |
| `order_id` | 1107 |
| `amount_cents` | 26700 |
| `reason` | damaged |
| `evidence` | "all three shades are cracked" |
| `rule` | $200 or more |
| `asked_by` | refund service |
| `asked_at` | Monday, 17:00 |
| `status` | waiting |

Eva sees all of this. The amount matters most, because it is what Eva says yes to.

Allow only one open request for each order. If the customer asks again, they get the same request, not a second one.

### 2. Take the first answer only

Eva and Tom both have the page open. Eva approves, and a second later Tom refuses. Let the database decide who was first:

```text
function decide(id, person, answer):
  if person may not approve refunds: stop
  if person made this request: stop
  if answer is not "approved" or "refused": stop

  update approvals
    set status = answer, decided_by = person
    where id = id and status = "waiting" and asked less than 48 hours ago

  if no row changed: return "This request is no longer open."
```

The update changes the row only while it is still waiting. Tom's click finds nothing to change, and Tom sees why.

Take `person` from the signed-in session, never from the request itself. And **don't give `decide` to the model as a tool**. If the model can approve, there is no person in the loop.

### 3. Look again, then pay

```text
function continue_refund(id):
  request = load(id)
  if request.status is neither "approved" nor "paying": stop

  if request.status is "approved":
    order = load_order(request.order_id)
    if order is refunded or its amount isn't request.amount_cents:
      in one transaction:
        change "approved" to "outdated"
        ask again, if there is something left to refund
      stop
    change "approved" to "paying", and save the time
  else if request.paying_at is more than 24 hours ago:
    ask a person to look up the payment, and stop

  refund = pay(request.amount_cents, key = "refund:" + request.order_id)
  save refund.id and status = "paid"
```

Suppose the customer also called, and a colleague refunded one lamp by phone. Now $178 is left, and Eva approved $267. That yes was for something else, so we ask again. $178 is under our limit, but a person has started on this case, so a person finishes it.

Each `change` is an update like the one in step 2: it works only if the status is still the old one. If no row changed, another run was faster, and this one stops. That happens when an old server is still running while the new one starts.

`paying` is the checkpoint from the last lesson. After it, the money may have moved. A run that finds `paying` doesn't start thinking again. It sends the same payment with the same key, as long as the payment service still knows that key.

One more function runs when the program starts, and then every hour. It calls `continue_refund` for every request that is `approved` or `paying`, so an answer isn't lost if the program dies right after the click. It also sets requests that have waited for 48 hours to `expired`, and tells a person. Without that, a dead request would block the order for good.

### 4. Try the bad nights

The first row is the simple version from the beginning. We played the others through this code, with a stand-in for the payment service and a simulated crash:

| What happens | Paid | Request |
| :--- | ---: | :--- |
| The program waits in memory and restarts | $0 | lost |
| Eva approves the next morning | $267 | paid |
| Eva approves, then Tom refuses | $267 | paid |
| Eva and Tom both approve | $267 | paid |
| One lamp is refunded by phone, then Eva approves | $0 | outdated, and a new one for $178 |
| The program dies right after paying | $267 | paid, after the restart |
| Two runs overlap | $267 | paid, and the slower run stops |
| Kim, who may not approve, approves | $0 | still waiting |
| Nobody answers for 48 hours | $0 | expired, and a person hears about it |

[Run it yourself](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/core/08-durable-execution-hitl/lessons/02-human-in-the-loop-interrupts/data). It needs no model.

### 5. Know how your framework continues

LangGraph has this built in, as `interrupt()`. It saves the state and stops. Give it a checkpointer that writes to a database, or the question is lost in a restart, like at the beginning of this lesson.

When the answer comes, it doesn't continue at that line. [It runs the whole step again from its beginning](https://docs.langchain.com/oss/python/langgraph/interrupts#rules-of-interrupts).

So if a step sends a mail and then asks a person, the mail goes out twice. Put the question in a step of its own. The same page also says to look at the price, the stock or the rules again after a long wait.

---

## Common Pitfalls

- **Letting silence win.** After 48 hours our request expires, and the customer still has three broken lamps. Remind somebody before that. Count working days too: a request from Friday at 17:00 is 64 hours old on Monday at 9:00. And never count silence as a yes.
- **Asking about everything.** A person who gets 200 requests a day stops reading them. Let code decide what it can, and ask only about the rest.
- **A question without facts.** "Approve refund 1107?" can only be answered with a guess. Show the amount, the reason, the customer's own words and the rule that sent it here.
- **Approving with a link in a mail.** Some mail programs open links to check them. Let the link open a page, and let a signed-in person press the button there.

---

## Key Takeaway

> **Save the question and stop. When the answer comes, check that it still fits before you act.**
