# Sample Lesson: Deterministic Wrappers Around LLMs

> **Track:** Core Architecture · **Target Video Length:** 3 min · **Kind:** Concept

<!-- A short sample to copy. Real lessons read in 3 to 6 minutes. Replace everything, and delete these comments. -->

## Why This Matters

<!-- One real failure, told in a few sentences, before any theory. -->

A customer writes: "My desk lamp arrived and the shade came cracked." The refund service asks a model why they are writing, and the model replies:

```json
{ "reason": "damaged", "evidence": "the lamp was smashed" }
```

The reason is right. The quote is not: the customer never wrote those words. The reply is valid JSON, so the service saves the quote in the order's history, where the next person to read it will believe it.

---

## Mental Model

<!-- One idea and one picture. -->

A model can answer in many ways. Your code decides which answers get out.

![A dashed circle, the model, sits inside a solid frame, your code. Many answers leave the model. One passes the check and leaves the frame.](./figures/inside-code.svg)

Solid outlines are code: the same input gives the same result. Dashed outlines are the model: the same input may not.

---

## Worked Example

<!-- One real input, followed from start to finish. Run everything you show. -->

Ask for something code can check, then check it:

```text
function read_message(message):
  reply = call_model("Why is this customer writing? Quote their words.", message)
  if not matches_schema(reply):
    return send_to_person("no usable reply")
  if not quote_in(reply.evidence, message):
    return send_to_person("quote not found")
  return reply.reason
```

"The lamp was smashed" isn't in the message, so the ticket goes to a person. "The shade came cracked" is, so the reply gets through.

---

## Common Pitfalls

<!-- Two to four mistakes, each with what to do instead. -->

- **Checking only the shape.** A schema tells you the fields are there. It can't tell you they are true. Check at least one thing against data you already have.
- **Throwing an error when a check fails.** Bad replies are normal. Give them a route, such as a person or one retry.

---

## Key Takeaway

<!-- One sentence, identical here, on the last slide and in the video. -->

> **Put every model call inside code that checks it.**
