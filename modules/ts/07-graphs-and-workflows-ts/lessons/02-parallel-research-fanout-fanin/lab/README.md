# Lab: three parts at the same time

A planner splits a request into parts, Atlas looks them up at the same time, and code tells the reader what is missing. Read the lesson's [tutorial](../tutorial.md) first.

**You need** Node.js 22.18 or newer and about 3 GB of free memory for the tests. You need no API key, no model and no Docker.

`starter/` is the solution of the last lab. New in it:

- `src/report.ts`: the workflow begins with a plan and looks up each part, one after the other.
- `src/envelope.ts`: `branch()` gives one part its own deadline and its own clock.
- `replies/`: what real models answered for the review of November, with all parts and without one of them.
- `demo/gaps.ts`: plays back 20 real runs in which one part had failed.

```bash
cd starter
npm install
npm test           # 10 of 230 tests fail
npm run gaps
```

## See the problem

`BREAK` takes the model down for every question with this word in it, so the part about returned lamps fails:

```bash
BREAK=returned npm start
curl http://127.0.0.1:4000/reports -H "authorization: Bearer demo-mia" \
  -d '{"question":"Write a review of November: late parcels, returned lamps, and what customers wish for."}'
```

Look at the last sentence of the report. Then ask again without `BREAK`.

## Steps

All of them are in `src/report.ts`.

1. **TODO 1:** look up all parts at the same time. There are three places: the field `findings`, the step `research` and the way from the plan to it.
2. **TODO 2:** a part that fails or hangs must not take the others with it.
3. **TODO 3:** ask the writer only for what was found, and let code say the rest.

The tests have the same numbers.

```bash
npm test             # all 230 pass
npm run typecheck
```

Compare with `solution/` when you're done.

## See the time

With `SLOW_MS=1000 npm start`, looking up one part takes a second. The record in the first window has the time of the whole report in `total_ms`, and after TODO 2 also the time of each part.
