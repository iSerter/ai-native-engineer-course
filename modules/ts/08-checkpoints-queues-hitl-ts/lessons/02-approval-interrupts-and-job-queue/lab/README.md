# Lab: ask before you send

Atlas writes reports in the background. Before one goes to a colleague, the person who ordered it has to read it and say yes. Read the lesson's [tutorial](../tutorial.md) first.

**You need** Node.js 22.18 or newer and about 3 GB of free memory for the tests. You need no API key, no model, no Docker and no mail account. A stand-in for a mail service runs inside the app, and it sends nothing.

`starter/` is the solution of the last lab. New in it:

- `src/reports.ts`: the table of reports is now a queue too. Each report has a status and a lease.
- `src/worker.ts`: takes one report after the other. `src/main.ts` starts two of these.
- `src/mail.ts` and `src/mail-service.ts`: sending a mail with a key, and the stand-in.
- `src/server.ts`: `POST /reports` answers at once, and `POST /reports/<id>/answer` takes the answer.
- `demo/nights.ts`: plays nine ways in which it can go wrong, and counts the mails.

```bash
cd starter
npm install
npm test           # 32 of 279 tests fail
npm run nights     # nobody is asked, so nothing is sent
```

## Steps

1. **TODO 1:** give each report to one worker, and take it back from a dead one. In `src/reports.ts`, `take()`.
2. **TODO 2:** stop the workflow, and save the question. In `src/report.ts`, at three places: the step `ask` in `workflow()`, and the loop and the end of `runReport()`.
3. **TODO 3:** take the answer, and send the mail. In `src/reports.ts`, `answer()`. In `src/report.ts`, the `input` and `send()` in `runReport()`.

The tests have the same numbers. Do the steps in this order, because each one needs the ones before it.

```bash
npm test             # all 279 pass
npm run typecheck
npm run nights
```

Compare with `solution/` when you're done.

## Try it yourself

Start the app with `npm start`. In a second terminal, order a report for Omar. You get a number at once:

```bash
curl http://127.0.0.1:4000/reports -H "authorization: Bearer demo-mia" \
  -d '{"question":"Write a review of November: late parcels, returned lamps, and what customers wish for.","to":"omar"}'
```

Look at the report. It is waiting, and `asks` has the text and the ID of the question:

```bash
curl http://127.0.0.1:4000/reports/<id of the report> -H "authorization: Bearer demo-mia"
```

Stop the app and start it again. The question is still there. Now say yes, and watch the window of the app:

```bash
curl http://127.0.0.1:4000/reports/<id of the report>/answer -H "authorization: Bearer demo-mia" \
  -d '{"question":"<id of the question>","answer":"send"}'
```

With `LOSE_MAIL=1 npm start`, the mail service sends the first mail without telling us. Atlas tries again after about 15 seconds, and there is still only one mail.

A finished report says how it went with the mail:

| `mail.status` | Meaning |
| :--- | :--- |
| `sent` | Omar has it. |
| `refused`, `expired` | Mia said no, or didn't answer for 48 hours. |
| `outdated` | A document has changed since Mia was asked. |
| `unknown` | We tried, and heard nothing. Only Omar can tell. |
| `not sent` | Something broke before we tried. |

The app opens its database inside the process, so there can be only one process at a time. With a PostgreSQL server, the workers could also be programs of their own.
