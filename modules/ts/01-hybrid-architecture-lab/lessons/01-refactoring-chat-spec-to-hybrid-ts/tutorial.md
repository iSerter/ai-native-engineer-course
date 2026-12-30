# Lab: Refactoring a Chat Spec into Hybrid TS Boundaries

> **Track:** TypeScript Full-Stack · **Target Video Length:** 4 min · **Kind:** Lab

## Why This Matters

In this course you build **Atlas Workspace**, a research assistant for teams. Somebody has already written a first version in one afternoon. It is a single prompt with five rules:

```text
1. People on the free plan get at most 3 briefs a day.
   If the limit is reached, refuse.
2. Use only documents of the person's own team. Never mention other documents.
3. Use at least two documents.
   If fewer than two are relevant, say so and don't write a brief.
4. End each sentence with the ID of the document it comes from, like [D1].
5. Write at most 80 words.
```

We ran it 25 times with Claude Haiku 5.5, and it looked good. It refused the fourth brief each time and never gave away a secret. Then we looked closer:

- The confidential contract of the management team was in **every** prompt. Only a sentence kept it out of the answers.
- Mia asked what late parcels cost. Mia's documents don't say. The model said so, but it named a document as the source for that, in 5 of 5 runs.
- Mia asked why lamps come back. One document answers that, but the model nearly always added others that don't.

And nobody counts Mia's briefs. The prompt only gets a number.

---

## Mental Model

Take each rule out of the prompt and ask: could code do this? If yes, there are only two places for it, before the model call or after it.

![Before the model, code picks the readable documents and reserves one of three briefs. The model finds points, quotes and gaps. After the model, code checks every quote and keeps at most four points.](./figures/before-and-after.svg)

| Rule | New place |
| :--- | :--- |
| 1. Three briefs a day | Before: count and refuse, without a model call |
| 2. Own documents only | Before: other documents never reach the prompt |
| 3. At least two documents | Gone: show the sources |
| 4. Name the source | After: check the quote, then write the `[D1]` |
| 5. Keep it short | After: at most four points |

Rule 3 goes because it is wrong for some questions. One document can be enough. So we show how many there are, and the reader judges.

Four points is a looser limit than 80 words. In return, code can keep it every time.

---

## Worked Example

Get the [lab folder](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/01-hybrid-architecture-lab/lessons/01-refactoring-chat-spec-to-hybrid-ts/lab). You need Node.js 22.18 or newer, which runs TypeScript files directly. You need no API key: the model's replies are saved.

```bash
cd starter && npm install
npm test        # all 14 fail
```

### 1. Before the model

Rule 2 becomes one line. What isn't in the prompt can't come out of it:

```ts
export const readableBy = (person: Person, documents: Document[]) =>
  documents.filter((document) => document.team === person.team);
```

Rule 1 needs a counter that checks and counts in one step. Put no `await` between the two, or ten requests at the same moment all see "2 used":

```ts
reserve(person: Person, day: string): boolean {
  const key = `${person.id} ${day}`, used = this.used.get(key) ?? 0;
  if (used >= BRIEFS_A_DAY[person.plan]) return false;
  this.used.set(key, used + 1);
  return true;
}
```

This works in one process. With several servers, the database has to do it, which comes later in the course.

### 2. The model

What is left for the model is reading. Its reply is a form, not a finished text:

```json
{
  "points": [
    {
      "claim": "Some lamps were too tall",
      "document": "D3",
      "quote": "7 were too tall"
    }
  ],
  "missing": ["The documents don't say why the shades cracked"]
}
```

Why `missing`? We wanted to know why the model adds unrelated documents. Rule 3 was our suspect: "Use at least two documents." So we asked the lamp question 20 times with each of four prompts:

| Prompt | Added unrelated documents |
| :--- | ---: |
| Chat, all five rules | 17 of 20 |
| Chat without rule 3 | 19 of 20 |
| Form with `points` only | 17 of 20 |
| Form with `points` and `missing` | 1 of 20 |

We were wrong about rule 3. What helped was a field for what the documents *don't* say, with one sentence that explains it. It also helped with the cost question: the first form never said that the cost is missing (0 of 5), and the second always did (5 of 5). **Give the model a place to say what it doesn't know. And test your suspect before you blame it.**

In TypeScript, the reply has the type `unknown` until a function has checked it:

```ts
export type AskModel =
  (question: string, documents: Document[]) => Promise<unknown>;
```

### 3. After the model

The document must be one that Mia may read, and the quote must really be in it, word for word:

```ts
const holds = (point: Point) =>
  point.claim !== "" && readable.some((document) =>
    document.id === point.document && quoteIn(point.quote, document.text));

const good = points.filter(holds).slice(0, MAX_POINTS);
```

Then code writes the text and the `[D1]`. If the model puts a `[D1]` into a claim, code removes it.

If the call fails, `giveBack` returns the brief to Mia. In the chat version, Mia had to explain "my last two briefs failed" to the model. Now it's just true.

### 4. Test it without a model

`createBrief` gets the model as an argument, so a test can pass in any reply, also bad ones:

```ts
test("ten requests at the same moment make three briefs", async () => {
  const all = deps(says(good));
  const results = await Promise.all(
    Array.from({ length: 10 }, () => createBrief(all, mia, QUESTION)));

  assert.equal(results.filter((one) => one.status === "done").length, 3);
});
```

All 14 tests take less than a second and cost nothing.

### What code still can't check

Code checks the quote, not the claim. A model can write "No customer complained about late parcels" next to a real quote about 41 complaints, and our code would print it. In one of our runs, a claim really did say the opposite of its quote. Showing the quote to the reader helps, and module 10 shows how to measure such mistakes. [Our saved runs](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/01-hybrid-architecture-lab/lessons/01-refactoring-chat-spec-to-hybrid-ts/data) are in the repository.

---

## Common Pitfalls

- **Moving every sentence as it is.** Ask first what a rule was for. Rule 3 would have been easy to code, and still wrong.
- **Casting the reply.** `reply as Brief` makes the compiler quiet and checks nothing. Take `unknown`, and look at each field.
- **Counting after the model call.** Then ten quick requests all pass the check before the first one is counted. Reserve first, and give back if it fails.

---

## Key Takeaway

> **Move each rule out of the prompt to a place before or after the model call, where a test can reach it.**
