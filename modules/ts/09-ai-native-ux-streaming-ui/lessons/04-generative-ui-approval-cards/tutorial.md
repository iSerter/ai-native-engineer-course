# Lab: Generative UI for Interactive HITL Approval Diffs

> **Track:** TypeScript Full-Stack · **Target Video Length:** 4.5 min · **Kind:** Lab

## Why This Matters

Atlas has read the documents and drafted three tasks. At the end, the model tells Mia about them. This is from a real reply of Claude Haiku 5.5:

> They cover cracked shades (9), listings that overstate height (7), and wrong items shipped (6). They are drafts and won't be created until you approve them.

In a chat, Mia now types "yes". But yes to what?

The document only says "7 were too tall". It says nothing about listings. And the task that our code will create has another text again: "Check lamp height listings against actual product dimensions". Mia hasn't seen that one.

A yes in a chat is a yes to the model's **words about** the action. Our code then runs the action itself. If the two are different, nobody notices.

---

## Mental Model

![The model sends data. Code checks it and draws a card with the reader, the exact text and two buttons. Mia's yes goes to the question with this text, and then code sends it.](./figures/card.svg)

So we show the action itself, as a **card**. The model may fill it in: a title, a quote, a text. Everything else is ours: which cards exist, what they show, which buttons they have, and what the buttons say.

This is often called **generative UI**. The name sounds as if the model writes the page. In this pattern, it only sends data to components that we have written. If a model could write the buttons too, then a sentence in some document could end up on a button.

---

## Worked Example

Get the [lab folder](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/09-ai-native-ux-streaming-ui/lessons/04-generative-ui-approval-cards/lab).

```bash
cd starter && npm install
npm test          # 17 of 406 fail
npm start         # http://127.0.0.1:4000/login/mia
```

### 1. A card is data (TODO 1)

```ts
const MailCard = z.strictObject({
  kind: z.literal("mail"),
  to: z.string(),
  text: z.string().nullable(),     // exactly what will be sent
  question: z.string().nullable(), // a yes counts only for this one
  …
});
const Card = z.discriminatedUnion("kind", [MailCard, TaskCard]);
```

A `draft_task` call of the model becomes a task card. A report that waits for Mia becomes a mail card. On the page, a `switch` over `kind` picks the component.

Why does the page check what our own server sends? Because a question can stay open for two days, and so can Mia's tab. Meanwhile we deploy a new server. It may send a kind of card that the old page doesn't know, or a mail with a new field `copyTo`. With `z.object`, zod would drop this field without a word, and Mia would say yes to a mail that also goes to somebody else.

`strictObject` refuses it. And a card that the page can't read has **no buttons**, only a line that says "Please reload the page".

### 2. The button says what happens

The button isn't called "OK". It says "Send to Omar". Above it is the text, word for word, as it will go out. If the critic of [module 7](../../../07-graphs-and-workflows-ts/lessons/01-generate-critique-refine-graph/tutorial.md) had doubts that the writer couldn't solve, they are on the card too, as long as the doubtful words are still in the text.

### 3. Show the change (TODO 2)

The saved report has this sentence in it: "Lamps normally arrive in three to five working days [H18]." It's true, but this mail is about November. So Mia deletes it.

Now the card has to show Mia what is different from Atlas's text:

> 41 of 180 customer messages … [D1]. ~~Lamps normally arrive in three to five working days [H18].~~ 22 lamps were returned: …

Our code compares the two texts word by word. It looks for the largest number of words that can stay, in the same order. Everything else is old or new:

```ts
most[i][j] = same(i, j)
  ? 1 + most[i + 1][j + 1]
  : Math.max(most[i + 1][j], most[i][j + 1]);
```

Don't let a model describe the change. "I made it a bit shorter" is again only words about the action.

### 4. A new text is a new question (TODO 3)

Mia has the page open in two windows. In the first one, Mia changes the text. The second one still shows the old text, with a button "Send to Omar". What may this button do?

Nothing. In [module 8](../../../08-checkpoints-queues-hitl-ts/lessons/02-approval-interrupts-and-job-queue/tutorial.md), each question got an ID, and an answer has to name it. So a new text gets a new ID (shortened):

```ts
const asks = {
  ...old, id: randomUUID(),
  report: { ...old.report, text },
  was: old.was ?? old.report.text, // what Atlas wrote
};
await db.update(reports).set({ asks, askedAt: sql`now()` })
  .where(isOpen(person, id, question)); // the one that Mia has read
```

| What Mia does | The server says |
| :--- | :--- |
| Changes the text in window 1 | OK, and it's a new question |
| Presses "Send to Omar" in window 2, under the old text | 409: please read the card again |
| Presses "Send to Omar" in window 1 | OK, and Omar gets this text |

The new question also gets its own 48 hours. And saving a change is never a yes. Mia first sees the difference, and then decides.

---

## Common Pitfalls

- **One button for everything.** "Approve all" is a yes to a list that nobody has read. Each card has its own buttons.
- **Too many cards.** If Atlas asks before every search, people click without reading. Ask before something that other people see, or that you can't take back.
- **Leaving the yes to a library.** The AI SDK also [draws your own components](https://ai-sdk.dev/docs/ai-sdk-ui/generative-user-interfaces) for the tool calls of a model, and it can [stop a tool until a person agrees](https://ai-sdk.dev/docs/ai-sdk-ui/chatbot-tool-usage). But its docs warn that a changed page can [make up the yes](https://ai-sdk.dev/docs/agents/tool-approvals), unless you turn on signatures. And a signature doesn't say who agreed. Your server has to check that, and to which text.

---

## Key Takeaway

> **Let the model fill in the card, but let code draw it, show exactly what will happen, and count a yes only for that.**
