# Beyond the Chat Box: Designing AI-Native Surfaces

> **Track:** TypeScript Full-Stack · **Target Video Length:** 3 min · **Kind:** Concept

## Why This Matters

Atlas can write a report, ask Mia, and mail it to Omar. We have talked about Mia's page in many lessons, but we never built it. Now we do.

The first idea is usually a chat. This is how it could go:

```text
Mia:    Write a review of November for Omar.
Atlas:  I'm working on it…
Atlas:  41 of 180 customer messages in November were about late
        parcels. 22 lamps were returned. One customer asked for
        Saturday deliveries.
Mia:    Leave out the Saturday deliveries.
Atlas:  41 of 180 customer messages in November were about late
        parcels. 22 lamps came back.
Mia:    Where is the 22 from?
Atlas:  From the list of returns.
Mia:    Good. Send it.
```

Send what? There are two reviews in this chat. And did only one sentence change? No: the lamps "were returned", and now they "came back". Here that's harmless, but Mia only finds out by scrolling up and comparing. And our program has to guess what "it" means.

---

## Mental Model

![On the left, a chat with two versions of the review and the message "Send it". On the right, a page with one review, its status, its sources and the buttons Send and Don't send, and a text box below.](./figures/list-and-thing.svg)

A chat is a **list**. It is sorted by time, and what is in it doesn't change.

A report is a **thing**. It has a text, sources and a state, and they do change. So give it one place on the page, and change it there.

Could we just put a "Send" button under each message? Then the old review keeps its button too. Some chat apps open a panel next to the chat instead. That's the idea of this lesson: one place for the thing.

---

## Worked Example

### 1. Sort what Mia does

| Mia wants to | In the chat | On the page |
| :--- | :--- | :--- |
| know how far it is | "I'm working on it…" | one line that changes: "2 of 3 parts found" |
| check a number | ask, and trust the next answer | click on it, and read the sentence in the document |
| change a sentence | ask, and get a whole new text | change this sentence |
| say yes | "Send it" | a button under exactly this text |
| ask for something new | type it | type it |

Look at the last row. The text box stays, because nobody can make a button for every wish. This is the rule:

- **You know all possible answers:** show them. "Send" and "Don't send" are two buttons.
- **You don't know them:** let people type.

### 2. List the states first

Before you build the first component, write down every state that the work can be in. For a report, these are:

| State | What Mia sees | What Mia can do |
| :--- | :--- | :--- |
| queued | "Starts soon" | close the page |
| running | the step, and what it has found so far | close the page |
| waiting | the text, its sources, and who will get it | change it, send it, or don't |
| answered | "Your answer is saved" | close the page |
| done | the text, and what became of the mail | copy it |
| nothing found | "Your documents say nothing about this" | ask in other words |
| too long | which document it couldn't read | ask for less |
| stopped, failed | that it didn't work, and doesn't count | try again |

It's tempting to build only the row "done", because that's the one in every demo. But Mia decides in the other rows if Atlas can be trusted.

Three things that the table shows:

- **A row isn't always a status in the database.** After Mia's yes, the report is `queued` again. If the page then says "Starts soon", Mia thinks that the answer got lost. So our API has to return the answer too.
- **A changed text needs a new yes.** If Mia changes a sentence while the report is waiting, that's [a new question with a new ID](../../../08-checkpoints-queues-hitl-ts/lessons/02-approval-interrupts-and-job-queue/tutorial.md).
- **No row may leave Mia stuck.** If the last column is empty, something is missing. If we don't know whether the mail is out, for example, we have to say "Please ask Omar".

TypeScript can check that you haven't forgotten a status:

```tsx
function ReportCard({ report }: { report: Report }) {
  switch (report.status) {
    case "queued":  return <Queued />;
    case "running": return <Running step={report.step} />;
    // … one case for each status
    default:
      report satisfies never;
      return <Unknown />; // "Please reload the page"
  }
}
```

If the page and the server share the type `Report`, a new status no longer compiles until the page has an answer to it. The last line is for tabs that were open before you deployed: they run the old page, and get the new status.

### 3. Show what the program knows

The model can't know some facts about its report. One part was never written. A document was too long to read. No critic has read the text. Our code knows all of this for sure, so code says it.

A gap belongs in the text itself, because Omar has to know about it too. What helps Mia to decide goes next to it.

Don't ask the model how sure it is and print "92% sure". That number is just more text from the model, and [studies often find it too high](../../../../core/01-ai-native-mindset/lessons/01-probabilistic-vs-deterministic/tutorial.md).

### 4. Test it with three questions

Microsoft has published [18 guidelines for products with AI](https://www.microsoft.com/en-us/haxtoolkit/library/). Three of them are a good test for each row that shows a text:

1. **Can I ignore it?** (Guideline 8.) Mia closes the report, and nothing is sent.
2. **Can I repair it?** (Guideline 9.) Mia changes one sentence, without a new request.
3. **Can I see why?** (Guideline 11.) Mia clicks on the 22, and reads where it comes from.

The chat from the beginning fails the second and the third. In the next three labs we build the page: first a brief that shows its states while it is written, then sources and changes, then the approval of a report.

---

## Common Pitfalls

- **Taking the text box away.** Buttons only cover what you thought of. Keep a place to type, and put the result on the page.
- **One spinner for everything.** Three seconds and three minutes need different pages. If it takes long, say which step it is, and that Mia can leave.
- **Letting the model draw the buttons.** The model may suggest a text. Which buttons there are, and what they do, comes from code. Otherwise a document could talk the model into a "Send" button.

---

## Key Takeaway

> **Give the work one place on the page that shows its state, and keep the text box for what no button can say.**
