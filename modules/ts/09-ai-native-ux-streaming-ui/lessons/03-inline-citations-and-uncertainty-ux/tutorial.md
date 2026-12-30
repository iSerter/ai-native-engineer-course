# Lab: Inline Citations, Failure States & One-Click Undo/Edit

> **Track:** TypeScript Full-Stack · **Target Video Length:** 4 min · **Kind:** Lab

## Why This Matters

Atlas has written a brief for Mia. This is its first sentence:

> Late parcels were a major complaint in November, about 22% of messages [D1].

Is that right? `[D1]` looks like proof, but it's only a label. Mia has to find the document, read it, and look for the right place. Most people won't do that.

The document says "41 of 180 messages". That is 22.8%, so 23% would be closer. For another question, the same model did write "about 23%". Neither number is in the document. The model must have calculated them.

And if Mia finds the mistake, what then? The brief is finished. All they can do is copy it to another program.

---

## Mental Model

![The model writes a sentence and its quote. Code finds that the words of the quote are in the document, and that the number 22 isn't. A person decides if the sentence and the quote say the same.](./figures/three-checks.svg)

Our model has to give a quote for each sentence. So far, we checked that quote and threw it away. Now we keep the sentence, its quote and its document together. Then three checks are possible:

- **Are the words of the quote in the document?** Code knows.
- **Are the numbers of the sentence in the document?** Code knows.
- **Does the sentence say the same as the quote?** Only a person can decide. We make that quick.

---

## Worked Example

Get the [lab folder](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/09-ai-native-ux-streaming-ui/lessons/03-inline-citations-and-uncertainty-ux/lab).

```bash
cd starter && npm install
npm test          # 17 of 366 fail
npm start         # http://127.0.0.1:4000/login/mia
```

### 1. Keep the sentence and its quote together

```ts
type Sentence = {
  n: number;          // stays the same when others are removed
  claim: string;      // "Late parcels were …, about 22% of messages"
  document: string;   // "D1"
  quote: string;      // "41 of 180 messages in November were …"
  unknown: string[];  // ["22"]
  was: string | null; // what Atlas wrote, if Mia has changed it
};
```

A brief is now a list of these. The text on the page is made from the list.

### 2. Open the document at the quote (TODO 1)

A click on `[D1]` opens the document, and the page marks the quote. For that, we need its exact place. `text.indexOf(quote)` isn't enough, because models change commas and capitals. So `findQuote` compares word by word, as our [check of the quotes](../../../01-hybrid-architecture-lab/lessons/01-refactoring-chat-spec-to-hybrid-ts/tutorial.md) does, and returns the place in the original text.

The document is loaded when Mia clicks, and not before. So the page can meet three situations, and each one has its own words:

| When Mia clicks | The page says |
| :--- | :--- |
| The quote is there | "The marked words are really in this document. Do they say the same as the sentence?" |
| Somebody has changed the document | "This document has changed. It no longer says: …" |
| Mia may not read it any more | "You can't open this document any more" |

The first text ends with a question. We don't write "verified", because code has only compared words.

### 3. Point at the doubtful number (TODO 2)

Mia won't click on every source. So the page has to say where a click is worth it:

```ts
const known = new Set(numbersIn(`${title} ${text}`).map(valueOf));
return [...new Set(numbersIn(claim))]
  .filter((one) => one !== "one" && !known.has(valueOf(one)));
```

The button now says `[D1, check 22]`.

Numbers can also be words, up to twelve in our lab. `valueOf` makes "3" out of "three". We leave out "one", because it's often no number, as in "no one".

How often does this happen? `npm run numbers` looks at all 34 sentences of 12 replies from Claude Haiku 5.5, to four questions:

```text
34 sentences in 12 replies from claude-haiku-5-5
34 have a quote that is really in the document
3 have a number that isn't in the document:
```

Two of the three are "about 22%" and "about 23%". The third one says that lamps came back "for three recorded reasons". The document lists three reasons, so that's fine. The model has counted them. So the page says "check", and not "wrong". It's a small sample, so don't expect the same share in your app.

The check also misses things. One of the 34 sentences says: "Most November returns were for a cracked shade (9 of 22 lamps)." Both numbers are in the document, but 9 of 22 is 41%, and that isn't "most". That's why the page asks Mia.

### 4. Change it, and take it back (TODO 3)

Mia writes "41 of 180 messages were about late parcels" instead. We don't overwrite the old text. Each change is a new row:

| Version | First sentence | Undo goes to |
| :--- | :--- | :--- |
| 1, from Atlas | "…, about 22% of messages" | – |
| 2, Mia's change | "41 of 180 messages …" | 1 |
| 3, Undo | "…, about 22% of messages" | – |

Undo adds a row too. So nothing gets lost, and each number means one text forever. That helps when Mia has the brief open in two windows:

```ts
const added = await db.insert(briefVersions)
  .values({ brief: id, version: seen + 1, points, before })
  .onConflictDoNothing().returning();
return added.length === 1;
```

`seen` is the version that the window shows. If the other window was quicker, `seen + 1` is taken, and the database adds nothing. The page then shows the newest version and says so. Nobody's change disappears without a word.

After a change, the button says `[D1, changed by you]`, and the source shows what Atlas wrote. Nobody should think that Atlas wrote Mia's words.

---

## Common Pitfalls

- **A percentage from the model.** "Confidence: 92%" looks exact, but the model has written that number too. Show what code has found out: this number isn't in the document.
- **Checking the rights only once.** Mia could read the document when the brief was written. Next month, Mia may work in another team. Check it again at each click, and give the same answer for "not allowed" and "doesn't exist". In our lab, the brief itself keeps its sentences and quotes. Decide if that's right for your documents.
- **Undo that deletes.** If Undo removes version 2, the next change is version 2 again. A window that still shows the old version 2 can then overwrite the new one.

---

## Key Takeaway

> **Keep each sentence together with its quote, so that people can check it, change it, and take the change back.**
