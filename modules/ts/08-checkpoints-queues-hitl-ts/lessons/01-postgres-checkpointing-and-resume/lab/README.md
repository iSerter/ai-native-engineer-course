# Lab: a report that survives a crash

Atlas saves every step of a report in PostgreSQL. When the process dies, the next start finishes the report. Read the lesson's [tutorial](../tutorial.md) first.

**You need** Node.js 22.18 or newer and about 3 GB of free memory for the tests. You need no API key, no model and no Docker. PostgreSQL runs inside the process, as in module 6.

`starter/` is the solution of the last lab. New in it:

- `src/reports.ts`: a table with every report that somebody asked for.
- `src/db/open.ts`: makes `steps`, the checkpointer of LangGraph for PostgreSQL. `src/db/pool.ts` connects it to our database.
- `src/server.ts`: `GET /reports` lists your reports, and `GET /reports/<id>` shows one.
- `demo/kill.ts`: kills a process in the middle of a report, starts it again, and counts the model calls.

```bash
cd starter
npm install
npm test           # 10 of 249 tests fail
npm run kill       # takes about 15 seconds
```

## Steps

All of them are in `src/report.ts`.

1. **TODO 1:** save every step, and go on after the last one that was saved. There are two places: the end of `workflow()`, and `runReport()`.
2. **TODO 2:** continue the reports that the last process has left behind, in `continueReports()`. `src/main.ts` calls it at every start.
3. **TODO 3:** delete steps that nobody needs, or that no longer fit. There are two places in `runReport()`.

The tests have the same numbers. The tests of TODO 3 need TODO 1.

```bash
npm test             # all 249 pass
npm run typecheck
npm run kill
```

Compare with `solution/` when you're done.

## Kill it yourself

Let the model take 5 seconds for each part, and ask for a report:

```bash
SLOW_MS=5000 npm start
curl http://127.0.0.1:4000/reports -H "authorization: Bearer demo-mia" \
  -d '{"question":"Write a review of November: late parcels, returned lamps, and what customers wish for."}'
```

While it is working, kill it from another window. The second line finds the process that listens on the port:

```bash
kill -9 $(lsof -tiTCP:4000 -sTCP:LISTEN)
```

Start it again, and look at your reports:

```bash
npm start
curl http://127.0.0.1:4000/reports -H "authorization: Bearer demo-mia"
```

The daily limit still counts in memory, so it starts at zero after a restart.
