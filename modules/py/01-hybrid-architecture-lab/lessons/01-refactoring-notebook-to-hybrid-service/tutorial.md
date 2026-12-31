# Lab: Refactoring a Notebook Prototype into a Hybrid FastAPI Service

> **Track:** Python Agents · **Target Video Length:** 4 min · **Kind:** Lab

## Why This Matters

In this course you build **Meridian**, a service that answers questions about the orders of a lamp shop. Version 0 is a notebook. It puts the whole table, 240 orders, into a prompt and asks the model:

> How much money did we refund for lamps that came back in November?

We sent this 25 times to Claude Haiku 5.5. These are two of the answers:

```text
We refunded $2,373.00 for the 22 lamps returned in November 2026,
based on each order's sale price.

We refunded $2,224.00 for the 21 lamps returned in November,
assuming each refund equals the order price (…).
```

The first one is right, and so were 23 of 25. In the other two, the model missed a lamp for $149. Both answers sound equally sure, and neither says which orders it counted. To find out which one is wrong, you have to do the sum yourself.

There's a second problem. The table has a column with what each lamp costs the shop, and only management may see it. When Mia from support asked about it, the model refused, 5 of 5 times. But the numbers were in every prompt, and only a sentence kept them out of the answers.

---

## Mental Model

A question about numbers has two parts. *What* does the person want to know? That takes language, so the model reads it. *How much* is it? That takes counting, so code does it.

![The question goes to the model. The model writes a query with a measure and a month. Code checks the query, counts the orders, and answers $2,373.00 with the 22 orders behind it.](./figures/read-then-count.svg)

Between the two is a **query**: a small form that says what to count. The model fills it in, and it has no field for a number.

---

## Worked Example

Get the [lab folder](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/py/01-hybrid-architecture-lab/lessons/01-refactoring-notebook-to-hybrid-service/lab). You need [uv](https://docs.astral.sh/uv/getting-started/installation/), which also [gets Python for you](https://docs.astral.sh/uv/guides/install-python/). You need no API key: the model's replies are saved.

```bash
cd starter && uv sync
uv run pytest        # 25 of 34 fail
```

The notebook is in `starter/notebook/`, with all 25 answers.

### 1. The form (TODO 1)

The query is a Pydantic model. It makes the JSON Schema that the model has to follow, and it checks the reply:

```python
class Query(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    measure: Measure | None  # orders, returns, sales, refunds, …
    lamp: Lamp | None
    reason: Reason | None
    month: Month | None
    by: Literal["lamp", "reason", "month"] | None
    not_covered: str | None
```

(In the lab, each field also has a description for the model.)

Our schema allows `sales` split by the reason of a return. That makes no sense, because a lamp that stayed with its customer has no reason. So a validator refuses it:

```python
@model_validator(mode="after")
def reasons_belong_to_returns(self) -> Self:
    if (self.reason or self.by == "reason") \
            and self.measure not in ABOUT_RETURNS:
        raise ValueError(f"{self.measure} can't be split by …")
    return self
```

### 2. Rights, before anything is counted (TODO 2)

The prompt now has the question and the names of the measures, but no orders. So the costs can't leak from it. And who may ask for them is one line:

```python
def may_see(person: Person, query: Query) -> bool:
    return (query.measure not in ONLY_MANAGEMENT
            or person.team == "management")
```

Mia gets a 403, and Omar from management gets $77.00.

### 3. Count (TODO 3)

`numbers_for()` picks the orders that fit the query, groups them, and adds up. The prices are `Decimal`, not `float`, because this is money. Each number keeps its orders:

```python
return Number(label=label, value=value, shown=shown,
              orders=[order.order for order in group])
```

While writing it, we had to decide something that the notebook decided by itself, each time anew: does a lamp that was ordered in October and came back in November count as November? For returns and refunds, we say yes. For orders, sales and the return rate, the day of the order counts.

### 4. Put it together (TODO 4)

`answer()` asks the model, checks the reply, checks the rights and counts. Then code writes the text, and also how the question was read:

```json
{
  "status": "done",
  "text": "$2,373.00",
  "read_as": "Refunds · all lamps · November 2026, by the day the lamp came back",
  "numbers": [{
    "label": "total", "value": "2373.00", "shown": "$2,373.00",
    "orders": [1098, 1114, "…"]
  }],
  "not_covered": null
}
```

The last two fields are for the mistakes that are left. If the model picks the wrong month, `read_as` shows it. And `not_covered` is the place where the model says what the form can't express. We asked "How many shades cracked last month, and did the new box help?" The answer is 9, with this note:

> Whether the new box helped: the query has no packaging or box-change field, so it cannot compare cracked-shade returns before and after the switch.

This note is the model's own text, and nobody has checked it. A wrong number could still turn up in there. So label it as a note of the model, and keep it apart from the answer.

In FastAPI, the model is a [dependency](https://fastapi.tiangolo.com/advanced/testing-dependencies/). So a test can replace it with any reply, also with bad ones. All 34 tests take less than a second.

### What it changed

| | Notebook | Service |
| :--- | ---: | ---: |
| How many came back? | 24 of 25 right | 10 of 10 |
| How much did we refund? | 23 of 25 right | 10 of 10 |
| Which lamp has the highest return rate? | 23 of 25 right | 10 of 10 |
| Time for that last question | 14.1 s | 0.9 s |
| Tokens the model writes for it | 4,410 | 168 |

For the service, "right" means that the model wrote the right query. The rest is code. For the notebook, we only checked the number that was asked for. Three of the 23 right answers about the return rate also gave a wrong figure for another lamp. Times and tokens are medians.

Ten runs don't prove that it always works. But a wrong query is visible, and a wrong sum wasn't. [All runs and the script that counts them](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/py/01-hybrid-architecture-lab/lessons/01-refactoring-notebook-to-hybrid-service/data) are in the repository.

---

## Common Pitfalls

- **Testing the notebook once.** The first answer was right, and so were most of them. Ask the same question 25 times, and compare with a number that you have counted.
- **Letting the model write the sentence around the number.** Then it can still turn 22 into 21. Code writes the number and its explanation.
- **A form without a way out.** We asked "Which customer complains the most?", and the table has no customers. The model still counted something, mostly returns by reason, but it said so in `not_covered` in 10 of 10 runs. Show that note next to the number, not in small print.

---

## Key Takeaway

> **Let the model read the question, and let code count the answer.**
