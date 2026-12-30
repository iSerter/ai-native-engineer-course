# Lab: release day for Atlas

A new version of Atlas goes out while people use it. In this lab, nobody loses an answer, no name gets into the log, and the new prompt starts small. Read the lesson's [tutorial](../tutorial.md) first.

**You need** Node.js 22.18 or newer, and about 3 GB of free memory for the tests. You need no API key and no model.

`starter/` is the solution of the last lab. New in it:

- `src/errors.ts`: what the log may say about an error. `Known` is an error whose text we have written ourselves.
- `src/leave.ts`: what a copy does before it ends. `src/main.ts` calls it after `SIGTERM`. The workers and `src/report.ts` can hand a report back.
- `GET /health` and `GET /ready` in `src/server.ts`.
- `src/rollout.ts`, `prompts/brief-next.md` and the table `settings`: a new prompt, and who gets it.
- `src/db/only-adds.ts`: finds migrations that the old version may not survive.
- `demo/release.ts`: replaces two copies while people ask questions. That's `npm run release`.
- `src/percent.ts`: sets how many people get the new prompt. That's `npm run percent 5`.
- `demo/compare.ts`: compares the two prompts in the records. That's `npm run compare`.
- `deploy/checklist.md`: what to check before, during and after a release.

```bash
cd starter
npm install
npm test             # 11 of 526 tests fail
npm run release      # 10 of 64 questions get no answer
```

## Steps

1. **TODO 1:** say what went wrong, without the words of others. In `src/errors.ts`, `reasonOf()`.
2. **TODO 2:** finish the work before you go. In `src/leave.ts`, `leave()`.
3. **TODO 3:** give everybody a place from 0 to 99. In `src/rollout.ts`, `placeOf()`.

The tests have the same numbers.

```bash
npm test             # all 526 pass
npm run release      # with leave(), everybody gets an answer
npm run typecheck
```

Compare with `solution/` when you're done.

## Try it yourself

- Run `SLOW_MS=5000 npm start`, ask "What do our customers say about delivery?", and press Ctrl+C in the terminal at once. Does the page get its answer? Ctrl+C waits only two seconds. Then ask "Why do customers send lamps back?", and end Atlas with `kill -TERM` and its process ID. (It has to be another question, or the answer may come from the cache.)
- Run `npm run percent 100` and then `npm start | tee atlas.log`. Ask "What went wrong for our customers in November?", and stop Atlas. Then run `npm run compare < atlas.log`, and take the new prompt back with `npm run percent 0`.
- Write a migration that renames a column, and run the tests. How could you do the same in two releases?
