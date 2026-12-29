# Lab: a server with request envelopes

You give every request to **Atlas Workspace** an ID, a deadline and one ending. Read the lesson's [tutorial](../tutorial.md) first.

**You need** Node.js 22.18 or newer. No API key, and no model.

`starter/` is the solution of the last lab plus a small server. The server is finished: read `src/server.ts`, but you don't have to change it. You work in `src/envelope.ts` and `src/brief.ts`.

## See the problem

```bash
cd starter
npm install
SLOW_MS=15000 npm start      # a model that needs 15 seconds
```

In a second terminal, be a page that gives up after 3 seconds:

```bash
curl -m 3 http://127.0.0.1:4000/briefs \
  -H "authorization: Bearer demo-mia" \
  -d '{"question": "Why do customers send lamps back?"}'
```

`curl` stops after 3 seconds. The server works on, and only 12 seconds later does it print a record. Its outcome is `done`, although nobody got the brief. Stop the server with Ctrl+C.

## Steps

`npm test` shows 8 of 26 tests failing. TODOs 1 to 4 each have a test with the same number.

1. `src/envelope.ts`, **TODO 1:** at the deadline, stop the request as `"too late"`.
2. `src/envelope.ts`, **TODO 2:** `wait` returns the result of the work, or throws as soon as the request is stopped. It must also work if the request was stopped before. Remove your listener when you're done.
3. `src/envelope.ts`, **TODO 3:** only the first ending is saved, and it stops the clock.
4. `src/brief.ts`, **TODO 4:** enter the stages `context`, `model` and `validation`.
5. `src/brief.ts`, **TODO 5 and 6:** pass the signal to the model, wait through the envelope, and handle a stopped request. The last four tests turn green.

```bash
npm test             # all 26 pass
npm run typecheck
```

Now try both ways to stop, with `SLOW_MS=15000 npm start`:

- With `curl -m 3`, the record says `cancelled` after 3 seconds.
- Without `-m 3`, you get an answer after 9 seconds: `"reason":"too late"`.

Compare with `solution/` when you're done.

## Good to know

- `demo-mia` and `demo-omar` stand in for real logins, which come in module 5. Never use such fixed tokens outside a lab.
- Another port: `PORT=4001 npm start`.
- A local model works as in the last lab: `OLLAMA_MODEL=<model> npm start`.
