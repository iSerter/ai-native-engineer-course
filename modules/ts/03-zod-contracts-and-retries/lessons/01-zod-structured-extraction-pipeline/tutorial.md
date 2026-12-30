# Lab: Zod-Validated Structured Extraction Pipeline

> **Track:** TypeScript Full-Stack · **Target Video Length:** 4 min · **Kind:** Lab

## Why This Matters

A brief in Atlas Workspace has at most four points and three missing items. In Zod, that is easy to write down:

```ts
points: z.array(Point).max(4),
missing: z.array(z.string()).max(3),
```

Then we made a JSON schema from it for the model. Anthropic [answers a schema with `maxItems` with an error](https://platform.claude.com/docs/en/build-with-claude/structured-outputs/schema-rules), so we removed that keyword. We asked Claude Haiku 5.5 24 questions, twice each.

**20 of the 48 replies broke our contract.** Nearly all of them had more than three missing items. In our app, each of these replies is thrown away, and a model that costs twenty times as much has to try again.

The small model did nothing wrong. Nobody had told it about the limits.

---

## Mental Model

A **contract** says what a reply must look like. With Zod you write it once and use it three times:

![One contract makes three things: the TypeScript types, the schema that tells the model, and the check of the reply.](./figures/one-contract.svg)

Only the check knows every rule. The types know the shape, but not the limits. And the schema loses some rules on the way:

| Rule in Zod | Does the model see it? | Does the provider enforce it? |
| :--- | :--- | :--- |
| `z.object`, `z.string`, `z.enum` | Yes | Yes |
| `.min(1)` on a text | Yes | OpenAI does, Anthropic doesn't |
| `.max(4)` on a list | Anthropic returns an error | [OpenAI does](https://developers.openai.com/api/docs/guides/structured-outputs.md) |
| `.refine(...)`, your own rule | No, Zod leaves it out without a warning | No |

So if a rule can't travel as a keyword, say it in words.

---

## Worked Example

Get the [lab folder](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/03-zod-contracts-and-retries/lessons/01-zod-structured-extraction-pipeline/lab).

```bash
cd starter && npm install
npm test        # 11 of 66 fail
```

### The contract

```ts
export const Point = z.object({
  claim: z.string().trim().min(1)
    .describe("one short sentence in your own words"),
  document: z.string().trim().min(1)
    .describe("the ID of the document it comes from"),
  quote: z.string()
    .refine((quote) => wordsIn(quote).length > 1, "at least two words")
    .describe("the exact words in that document that show it"),
});
```

`.describe()` is the part for the model. It replaces the list of fields that used to be in the prompt. The type comes for free, with `z.infer<typeof Point>`.

### Say the lost rules in words

`z.toJSONSchema` can call a function of yours for every part of the contract. There we catch what would get lost (shortened):

```ts
for (const [keyword, say] of Object.entries(IN_WORDS)) {
  if (json[keyword] === undefined) continue; // maxItems, for example
  rules.push(say(json[keyword]));            // "at most 4 items"
  delete json[keyword];
}
for (const check of zodSchema._zod.def.checks ?? []) {
  if (check._zod.def.check !== "custom") continue; // not a .refine()
  rules.push(check._zod.def.error?.({}));    // "at least two words"
}
```

The rules then go behind the description of the field. This is what the model gets for `points`:

```text
the points that answer the question, the most important first;
at most 4 items
```

All providers get this one schema. That has a price: OpenAI would enforce `maxItems` for you, and now it can't. If you only use OpenAI, keep the keyword.

Zod can do much more than our contract needs, and we haven't looked up how every part of it travels. So the function throws an error for anything it doesn't know, such as `.optional()` or `z.discriminatedUnion()`, and for a `.refine()` without a message. You find out when the app starts, and not from a strange reply.

### Show the schema to local models

Ollama uses the schema to restrict the reply, and its documentation advises you to put it into the prompt too. Otherwise the model can't know your descriptions. So the adapter adds it to the instructions, and only there, because the others don't need it.

### Count again

The same 24 questions, twice each, with the rules in words:

| | Rules left out | Rules in words |
| :--- | ---: | ---: |
| More than 4 points | 5 of 48 | 0 of 48 |
| More than 3 missing items | 19 of 48 | 0 of 48 |
| **Breaks the contract** | **20 of 48** | **0 of 48** |

No larger model, no second call. We asked through Claude Code, where the model may think first, and the lab switches that off. So count again with your own setup. You can [read all 96 replies and both schemas](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/03-zod-contracts-and-retries/lessons/01-zod-structured-extraction-pipeline/data).

### Check it anyway

Words are a request. The provider enforces the shape, but nobody enforces a rule that is only in a description. So the last step stays:

```ts
export const readReply = (reply: unknown): Reading | null =>
  Reading.safeParse(reply).data ?? null;
```

It is the same contract, so the check can't forget a rule that the model was told, or the other way round.

### Give the whole thing a version

The instructions, the schema and the reply limit shape every answer. [The core lesson](../../../../core/03-structured-outputs-prompts/lessons/01-prompts-as-versioned-code/tutorial.md) showed why you want to know which ones were used. A hash of all three goes into the record of each brief:

```json
"version": "2e153bab"
```

Change `.max(4)` to `.max(5)`, and the version changes too, although the prompt file is the same.

---

## Common Pitfalls

- **The same limit in two places.** If the prompt says four and the code says five, nobody notices for months. Keep the number in the contract, and make the text from it.
- **A contract that is too strict.** One extra point now fails the whole reply. That is fine for us, as long as it almost never happens. If your model breaks a rule often and the reply is still useful, repair it in code, for example by cutting the list.
- **Trusting a helper without looking.** Anthropic's SDK also [moves such keywords into the description](https://platform.claude.com/docs/en/build-with-claude/structured-outputs/sdk-helpers#how-sdk-transformation-works). Print the schema that is really sent, and look for each of your rules, above all your own `.refine()` ones.

---

## Key Takeaway

> **Write every rule once, tell it to the model, and check it yourself anyway.**
