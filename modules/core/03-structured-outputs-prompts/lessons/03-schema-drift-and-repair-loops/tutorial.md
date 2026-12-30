# Handling Schema Drift & Self-Healing Validation

> **Track:** Core Architecture · **Target Video Length:** 3 min · **Kind:** Concept

## Why This Matters

We add `cancel_refund` to the list of reasons, test the new release and deploy it. Our customer from [the last lesson](../02-schema-contracts-and-constrained-decoding/tutorial.md) writes again:

> Please cancel the refund I asked for yesterday, my husband has fixed it.

This time the model gets it right:

```json
{ "reason": "cancel_refund", "evidence": "Please cancel the refund" }
```

But the code that reads the reply still has the old list of five. It rejects the reply. It also has a **repair loop**, often called self-healing: when a reply fails a check, it sends the problem back and asks again.

```text
reason must be one of: damaged, late, wrong_item, changed_mind, unclear
```

The model does as it is told and picks from the five: `damaged`. Every check passes, and the refund is paid. The loop has repaired a right answer into a wrong one.

We [played this with fixed replies](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/core/03-structured-outputs-prompts/lessons/03-schema-drift-and-repair-loops/data), not a live model. The second one isn't far-fetched, though. It is what `granite4:3b` really wrote when the old list was all it had.

---

## Mental Model

A reply can fail a check for two reasons, and they look the same from inside the loop:

| | A slip | Drift |
| :--- | :--- | :--- |
| What happened | The model broke the rules it was given | Your code has different rules from the ones the model was given |
| Example | A quote that isn't in the message | A reason that your code has never heard of |
| Does asking again help? | It can | No, the reply followed its rules |
| What to do | Ask once more | Alert someone, and send the ticket to a person |

Two questions tell them apart, in this order. **Did the reply follow the rules the model was given?** Those are the schema it was made with, and the instruction to copy the quote. If it did, **does our code know what to do with it?**

![A reply is checked against the rules the model was given. If it broke them, ask once more. If it followed them but our code doesn't know the reason, alert someone and send the ticket to a person. Otherwise, act on it.](./figures/two-questions.svg)

---

## Worked Example

### 1. Check against the right schema

The version from [the first lesson of this module](../01-prompts-as-versioned-code/tutorial.md) says which schema made the reply. Check against that one, never against a second copy of the list. Then ask separately whether your code knows what to do:

```text
function handle_message(message):
  check = checker(release.schema, message)    # not our own copy of the list
  reply = call_model(routes, instructions, message, release.schema, check)
  if reply is none:
    return send_to_person("no usable reply")

  reading = parse_json(reply.text)
  reason  = lowercase(reading.reason)         # some models change capitals
  if reason not in handlers:
    alert("no handler for", reason, release.version)
    return send_to_person("new reason")
  return handlers[reason](reading)
```

Now the same customer takes one call and reaches a person. Someone also learns that the code is behind:

| Asks to cancel, code not updated | Calls | Result |
| :--- | ---: | :--- |
| Checked against the old list | 2 | Refund paid |
| Checked against the release's schema | 1 | Alert, and a person |

### 2. Ask again for a slip, once

This is a real slip by the small model. The customer wrote "You said 3 days. It took 12.":

```json
{ "reason": "late", "evidence": "It took 12. (It took 12.)" }
```

The reason is right, but the quote isn't in the message. A second try is worth it here, and you can say what was wrong. Let `check` return the problem instead of `false`, and give it to the next attempt:

```text
function call_model(routes, instructions, message, schema, check):
  problem = none
  for route in routes:                    # two routes, so two calls at most
    prompt = instructions
    if problem:
      prompt += "An earlier reply was rejected: " + problem
    try:
      reply = adapters[route.adapter](route, prompt, message, schema)
    on error:
      record(route, error)
      continue
    problem = check(reply.text) if reply.end is "complete" else none
    if reply.end is "complete" and problem is none:
      return reply
    record(route, problem or reply.end)
  return none
```

It is the loop from [the provider lesson](../../../02-model-routing-economics/lessons/01-provider-agnostic-interfaces/tutorial.md) with one more line in the second prompt. It says "an earlier reply", because the second route may be another model. The limit stays at two calls, because [the deadline](../../../01-ai-native-mindset/lessons/02-latency-token-reliability-budgets/tutorial.md) hasn't moved.

Don't expect too much from repair. Of the small model's 80 test replies, three failed a check:

- One is the slip above.
- One was cut off at 50 tokens, and may well be cut off again.
- One can never pass. The whole message was "Refund?", and the model quoted it exactly. But our check wants two words, and the prompt never says so. That is drift too: our code had a rule that the model wasn't given. The fix is ours, in the prompt or in the check.

The 30 replies with a wrong reason passed, and nobody asks again about those.

Is naming the problem better than simply asking again? For slips, it can be. In [a later trial](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/03-zod-contracts-and-retries/lessons/02-self-healing-parse-retry-loop/data), Claude Haiku 5.5 was told to use at most 12 words for each claim, and 26 of 48 replies broke the rules. Asking again repaired 3 of them, and naming the problem repaired 24. Count it for your own model.

### 3. Catch drift before it ships

The best place to find a missing handler is the pull request that adds the reason. Read the list from `schema.json`, and check that the code covers it:

```text
test "every reason has a handler":
  for reason in schema.json's list of reasons:
    assert reason in handlers
```

```text
FAIL  no handler for cancel_refund
```

Other readers live elsewhere: a report, a mobile app, another team's service. They can't all change in the same second, so the order matters:

- **To add a reason:** first teach every reader about it, then release the prompt that uses it.
- **To remove one:** first release the prompt without it, then clean up the readers. Keep the ones that read old rows, because the old reason is still in your database.

---

## Common Pitfalls

- **A default that acts.** If unknown reasons fall into an `else` that pays, closes or files a ticket, drift does damage and nobody hears about it. The default is a person.
- **A loop without a limit.** Some replies never pass. Each try costs time and money, so stop at the number your deadline allows.
- **Making drift disappear.** Turning `reason` into free text stops the errors, and also the checks. Keep the list strict, and update it on purpose.
- **Not counting repairs.** A loop hides a prompt that is getting worse. Save how many replies needed a second try, for each version, and look when it rises.

---

## Key Takeaway

> **Ask the model again when it slipped, not when your own code is out of date.**
