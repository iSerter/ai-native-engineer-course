# Lab: approve exactly what you see

Atlas wants to send a mail and to create tasks. Each of these gets a card on the page, and Mia decides there. Read the lesson's [tutorial](../tutorial.md) first.

**You need** Node.js 22.18 or newer, a browser, and about 3 GB of free memory for the tests. You need no API key, no model and no Docker. The replies are saved ones.

`starter/` is the solution of the last lab. New in it:

- `src/cards.ts`: which cards there are, and what is in them. The server and the page both use this file.
- `src/inbox.ts`: makes the cards out of the reports and drafts in the database.
- `src/diff.ts`: compares two texts.
- `src/server.ts`: `GET /cards` returns the cards. `POST /reports/:id/text` changes the text of a mail, and `POST /drafts/:id/refuse` says no to a task.
- `web/Inbox.tsx`, `MailCard.tsx` and `TaskCard.tsx`: the cards on the page. `useCards.ts` loads them again every two seconds.

```bash
cd starter
npm install
npm test           # 17 of 406 tests fail
npm start          # then open http://127.0.0.1:4000/login/mia
```

Click on **Write it**, and wait for the card. Then change the text and save it. The card doesn't show what is different. And a second window that still shows the old text can now send the new one.

## Steps

1. **TODO 1:** check each card. In `src/cards.ts`, `readCards()`.
2. **TODO 2:** show what has changed. In `src/diff.ts`.
3. **TODO 3:** make a new text a new question. In `src/reports.ts`, `change()`.

The tests have the same numbers.

```bash
npm test             # all 406 pass
npm run typecheck
```

Compare with `solution/` when you're done.

## Try it yourself

Start the app again after each change to the code. Mia can order three things a day. Mails and task suggestions both count. Start the app again to begin from zero.

- Order a mail, and close the page. Open it again a minute later: the card is there.
- Open the page in two windows. Change the text in the first one, and press **Send to Omar** in the second one before it has loaded the cards again. You have two seconds. The server says no.
- Click on **Suggest tasks**, and then on **Create this task**. Atlas may not use the tracker yet, so the card shows a link. Connect it, go back, and try again. Or say no: nothing has happened yet.
- In `src/inbox.ts`, add a field `copyTo: "everyone"` to the mail card, and start the app. The page can't show this field, so the card has no buttons.

## What we left out

If you deploy a new version of the prompts or of the workflow while a mail waits, Atlas writes it again and asks again. Mia's changes to the old text are lost then.

With an API key in `.env`, any subject works. See `.env.example`.
