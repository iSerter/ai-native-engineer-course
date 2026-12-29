# PII Redaction, Secret Isolation & Safe Rollouts

> **Track:** Core Architecture · **Target Video Length:** 3 min · **Kind:** Concept

## Why This Matters

To find a bug, somebody switched on "log the full message" in the shop's assistant. Three months later, the logs hold thousands of names, addresses and phone numbers. Every developer can read them.

"No problem," says a colleague. "We'll run a filter over it." We tried one on ten messages that we made up. This is one of them:

> It's for my mother, Elena. She is 84 and can't read the small print.

No filter for emails and phone numbers finds that name.

---

## Mental Model

Before a system goes live, ask how far things can reach:

- **Data:** where does a customer's address end up? This is personal data, often called **PII** (personally identifiable information).
- **Secrets:** who gets to see the key for the payment service?
- **Changes:** how many customers does a new prompt reach on its first day?

![Code decides what passes. From a customer's message, the log gets only customer 7, order 1043 and the length. From a new prompt, only 98 of 2,000 customers get it first.](./figures/small-reach.svg)

Make each of these small on purpose. Then a mistake stays small too.

---

## Worked Example

### 1. Don't write it down

We marked 13 personal details in our ten messages and tried two filters. The phone pattern fits only the made-up numbers in them, and real ones are harder:

| Personal details | Patterns | Patterns and the customer's record |
| :--- | ---: | ---: |
| Emails, phone and card numbers | 5 of 5 | 5 of 5 |
| Names | 0 of 5 | 3 of 5 |
| Addresses | 0 of 3 | 1 of 3 |
| **Together** | **5 of 13** | **9 of 13** |

Patterns find what has a fixed form. The second filter also knows who is signed in, so it replaces Anna Visser's own name and address too. It still misses the neighbour, the mother and the new address. Special tools look for names too, but even they give [no guarantee](https://presidio.dataprivacystack.org/) to find everything.

So a filter is the second step. The first is to log only what you need:

```json
{ "customer": 7, "order_id": 1043, "characters": 54, "version": 13 }
```

That is enough to [follow a request](../../../11-observability-cost-control/lessons/01-opentelemetry-genai-conventions/tutorial.md). If you need the full text for a while, put the filter in front of it, let few people read it, and delete it after some days. The customer number is still [personal data in the EU](https://gdpr-info.eu/recitals/no-26/), because the shop can look up who it is.

### 2. Keep keys inside the tools

The model asks for a refund. It doesn't need the key for the payment service, so it should never see one:

```text
function pay_refund(user, order_id):
  key = read_secret("payment-key")        # not in the prompt, not an argument
  ...
```

What is in the prompt can come out in an answer, in a trace or in an error message.

Now test both. Invent a customer and a key that exist nowhere else, such as Quentin Zyx, 77 Nowhere Crescent. Send one request through the whole system, and search everything that was written down. In a small made-up log, before and after the fix:

```text
careless:  name in line 1, address in line 1, key in line 2, address in line 3
careful:   nothing
```

The address in line 3 came from an error message of the mail server. Nobody thinks of that one, but the search finds it. Search for the rare parts (`zyx`, `nowhere`) and ignore capitals, because other systems change the text. Encoded or shortened copies can still slip through.

### 3. Give a change to a few first

A new prompt has passed [its tests](../../../10-evals-datasets-regression/lessons/03-ci-regression-gates-for-prompts/tutorial.md). Real customers will still write things that no test contains. So version 13 starts with 5% of them:

```text
function version_for(customer):
  place = hash("prompt-13:" + customer) mod 100      # always the same, 0 to 99
  if place < percent: return 13
  return 12
```

With 2,000 customers, 98 get the new version. Each one stays on it, and at 25% they are all still in. The name of the rollout is part of the hash, so that the next one starts with other people.

(12 and 13 stand for the hashes from [module 3](../../../03-structured-outputs-prompts/lessons/01-prompts-as-versioned-code/tutorial.md).) `percent` is a setting, not code. Both versions are deployed, so going back means setting it to 0, without a new deployment and without a break.

Save the version when a conversation starts, and use the saved one until it ends. Otherwise the assistant changes in the middle of a talk. If the new version does harm, move the open conversations back too.

**How long should you wait at 5%?** That depends on what you want to see. This is the chance that at least one bad answer turns up:

| Bad answers | 20 answers | 100 | 500 |
| :--- | ---: | ---: | ---: |
| 1 in 10 | 88% | over 99% | over 99% |
| 1 in 100 | 18% | 63% | 99% |
| 1 in 1,000 | 2% | 10% | 39% |

Count answers, not hours. And you only see a bad answer if someone or something checks: a [rule in code or a judge](../../../10-evals-datasets-regression/lessons/02-two-tier-evals-code-and-llm-judges/tutorial.md), more cases handed to Eva, or a customer who writes again.

Version 12 gives bad answers too. So compare the share of bad answers in both versions over the same days. That's why the version is in the log. If 13 isn't worse, go to 25%, and then to 100%.

[Run all three examples](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/core/12-security-guardrails-prod/lessons/03-pii-redaction-and-zero-downtime-rollouts/data).

---

## Common Pitfalls

- **Cleaning only the main log.** Copies sit in traces, error reports, the queue, saved conversations and test data. The search from step 2 has to look in all of them. The model provider also gets each full message, so check how long it keeps them.
- **Changing two things at once.** A new prompt and a new model in the same rollout? If it goes wrong, you don't know which one it was.
- **A way back that nobody has tried.** Set the number to 0 once on a quiet day, before you need it.

---

## Key Takeaway

> **Write down only what you need, keep keys away from the model, and give every change to a few customers first.**
