# Lab: show the work

Atlas gets a page. Mia asks a question on it, and sees what happens: the search, the documents, and each point as soon as it is written and checked. Read the lesson's [tutorial](../tutorial.md) first.

**You need** Node.js 22.18 or newer, a browser, and about 3 GB of free memory for the tests. You need no API key, no model and no Docker. A saved reply is written again, as fast as a real one once came.

`starter/` is the solution of the last lab. New in it:

- `web/`: the page, in React. `App.tsx` has the text box, `BriefCard.tsx` shows one brief, and `ask.ts` talks to the server.
- `src/page.ts`: makes one file for the browser out of `web/`, with esbuild, when the app starts.
- `src/server.ts`: serves the page, and answers `POST /briefs` with a stream if the page asks for one.
- `src/events.ts`: writes and reads the events of a stream.
- `src/llm/`: asks the models for a stream too.
- `demo/watch.ts`: prints what the page shows, with the time.

```bash
cd starter
npm install
npm test           # 26 of 324 tests fail
npm start          # then open http://127.0.0.1:4000/login/mia and ask
```

The page stops at "Searching your documents", or shows no point until the end. `npm run watch` even crashes.

## Steps

1. **TODO 1:** read events that arrive in pieces. In `src/events.ts`, `eventsIn()`. Our page uses it, and so do we when a model streams to us.
2. **TODO 2:** tell the page about each checked point. In `src/brief.ts`, `onText`.
3. **TODO 3:** notice when the stream breaks off. In `web/ask.ts`.

The tests have the same numbers.

```bash
npm test             # all 324 pass
npm run typecheck
npm run watch
```

Compare with `solution/` when you're done.

## Try it yourself

Start the app again after each change, because it makes the page only once.

- Ask on the page, and press Ctrl+C in the terminal while the text appears. The page says that the connection broke.
- `STUMBLE=1 npm start`: the first reply is never good enough. The points disappear, and the page says that it tries again.
- `SLOW_MS=20000 npm start`: the model takes too long. After 9 seconds, the page says that this brief doesn't count.
- Ask four times. A free plan has three briefs a day, and the page says so. Start the app again to reset the counter.

You can also watch the stream itself:

```bash
curl -N http://127.0.0.1:4000/briefs -H "authorization: Bearer demo-mia" -H "accept: text/event-stream" \
  -d '{"question":"What do our customers say about delivery?"}'
```

With an API key in `.env`, any question works. See `.env.example`.
